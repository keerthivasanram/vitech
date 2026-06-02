import React, { useState, useRef, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import useUploadStore from '../store/useUploadStore'
import {
    Upload,
    File,
    X,
    CheckCircle,
    AlertCircle,
    FileUp,
    Sparkles,
    HardDrive,
    User,
    Briefcase,
    Hash,
    Tag,
    ChevronRight,
    FileSpreadsheet,
    Database,
    Shield,
    Cpu,
    Loader2,
    Trash2,
    Layout,
    StickyNote,
    BarChart3,
    Plus,
    Image,
    FolderUp
} from 'lucide-react'
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig'
import ModernModal from '../components/ModernModal'

// Split a string into lowercase word tokens, removing extension and separators
function tokenize(str) {
    return str.toLowerCase().replace(/\.[^.]+$/, '').split(/[\s_\-.()\[\]]+/).filter(Boolean)
}

// Token overlap: what fraction of candidate's tokens appear in the file name tokens
function tokenOverlap(fileNameNoExt, candidateName) {
    const fileTokens = tokenize(fileNameNoExt)
    const candTokens = tokenize(candidateName)
    if (candTokens.length === 0) return 0
    const matches = candTokens.filter(ct => fileTokens.some(ft => ft.includes(ct) || ct.includes(ft)))
    return matches.length / candTokens.length
}

// Return best matching candidate name if overlap >= 0.5, else null
function bestMatch(fileNameNoExt, candidates) {
    let best = null, bestScore = 0
    for (const name of candidates) {
        const score = tokenOverlap(fileNameNoExt, name)
        if (score > bestScore) { best = name; bestScore = score }
    }
    return bestScore >= 0.5 ? best : null
}

const averageProgress = (files) => {
    if (files.length === 0) return 0
    const total = files.reduce((sum, file) => sum + (Number(file.progress) || 0), 0)
    return Math.round(total / files.length)
}

const buildQueueStatus = (files) => ({
    pending: files.filter(file => file.queueState === 'pending').length,
    processing: files.filter(file => file.status === 'processing').length,
    completed: files.filter(file => file.status === 'completed').length,
    failed: files.filter(file => file.status === 'failed').length,
    total: files.length
})

const EnterpriseUpload = () => {
    const fileInputRef = useRef(null)
    const [ingestMode, setIngestMode] = useState('standard')
    const [dragActive, setDragActive] = useState(false)
    const [submitting, setSubmitting] = useState(false)
    const [selectedFiles, setSelectedFiles] = useState([])
    const [notification, setNotification] = useState({ show: false, message: '', type: 'success' })

    const {
        uploadStatuses, syncUploadStatuses, startUploadPolling,
        batchId, batchSummary, setBatchActive, clearBatch
    } = useUploadStore()

    const [metadata, setMetadata] = useState({
        directPath: '',
        clientName: '',
        year: '',
        productName: '',
        productSize: '',
        projectName: '',
        keywords: ''
    })

    // Folder-scoped upload: when the user lands here from inside a client/project folder
    // (e.g. /upload?client=ELGI&project=Booth-2024&folderId=abc), the destination is locked
    // to that scope and every uploaded file is stamped with folderId so it lands in that
    // exact folder rather than the project root.
    const [searchParams] = useSearchParams()
    const folderContext = {
        client:   searchParams.get('client')   || '',
        project:  searchParams.get('project')  || '',
        folderId: searchParams.get('folderId') || '',
        folderName: searchParams.get('folderName') || ''
    }
    const isFolderScoped = !!(folderContext.client || folderContext.project || folderContext.folderId)

    useEffect(() => {
        if (isFolderScoped) {
            setMetadata(prev => ({
                ...prev,
                clientName:  folderContext.client  || prev.clientName,
                projectName: folderContext.project || prev.projectName
            }))
            setAutoDetect(false)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [folderContext.client, folderContext.project, folderContext.folderId])

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
    };

    const [aiOptions, setAiOptions] = useState({
        processForAI: true,
        generateSummary: true,
        ocrOption: false
    })

    const [autoDetect, setAutoDetect] = useState(false)
    const [knownClients, setKnownClients] = useState([])
    const [knownProjects, setKnownProjects] = useState([])
    const [fileDetections, setFileDetections] = useState({})

    const [bulkStats, setBulkStats] = useState(null)
    const [showErrorLog, setShowErrorLog] = useState(false)
    const [modal, setModal] = useState({ isOpen: false, type: 'alert', title: '', message: '', placeholder: '', confirmText: '', cancelText: '', onConfirm: () => { }, onCancel: () => { } })

    const showModal = (config) => setModal({ ...config, isOpen: true });
    const closeModal = () => setModal(prev => ({ ...prev, isOpen: false }));

    const processingFiles = uploadStatuses.filter(file => file.status === 'processing')
    const failedFiles = uploadStatuses.filter(file => file.status === 'failed')
    const queueStatus = buildQueueStatus(uploadStatuses)
    const failedFilesLog = failedFiles
    const uploadProgress = processingFiles.length > 0 ? averageProgress(processingFiles) : 0
    const uploading = submitting || processingFiles.length > 0

    // Kick off global upload-status polling once on mount (store deduplicates)
    React.useEffect(() => {
        startUploadPolling()
    }, [])

    // Fetch known client and project names once on mount for auto-detection
    React.useEffect(() => {
        const fetchNames = async () => {
            try {
                const [cr, pr] = await Promise.all([
                    fetch(getApiUrl('/api/clients'),  { headers: authHeaders }),
                    fetch(getApiUrl('/api/projects'), { headers: authHeaders })
                ])
                const [cd, pd] = await Promise.all([cr.json(), pr.json()])
                setKnownClients(Array.isArray(cd) ? cd.map(c => c.name).filter(Boolean) : [])
                setKnownProjects(Array.isArray(pd) ? pd.map(p => p.name).filter(Boolean) : [])
            } catch {}
        }
        fetchNames()
    }, [])

    // Re-run auto-detection whenever selected files or autoDetect state changes
    React.useEffect(() => {
        if (!autoDetect || selectedFiles.length === 0) return
        setFileDetections(prev => {
            const next = {}
            for (const file of selectedFiles) {
                const key = file.name + file.size
                if (prev[key]) { next[key] = prev[key]; continue }
                const nameNoExt = file.name.replace(/\.[^.]+$/, '')
                next[key] = {
                    client:  bestMatch(nameNoExt, knownClients)  || 'Unknown',
                    project: bestMatch(nameNoExt, knownProjects) || 'Unknown'
                }
            }
            return next
        })
    }, [selectedFiles, autoDetect, knownClients, knownProjects])

    React.useEffect(() => {
        if (ingestMode === 'standard' && selectedFiles.length > 0) {
            const stats = {}
            selectedFiles.forEach(file => {
                const ext = file.name.split('.').pop().toLowerCase()
                stats[ext] = (stats[ext] || 0) + 1
            })
            setBulkStats({ totalFiles: selectedFiles.length, counts: stats })
        } else if (selectedFiles.length === 0) {
            setBulkStats(null)
        }
    }, [selectedFiles, ingestMode])

    React.useEffect(() => {
        const timer = setTimeout(async () => {
            if (ingestMode === 'bulk' && metadata.directPath) {
                try {
                    const response = await fetch(getApiUrl('/api/upload/bulk-stats'), {
                        method: 'POST',
                        headers: { ...authHeaders, 'Content-Type': 'application/json' },
                        body: JSON.stringify({ filePath: metadata.directPath })
                    })
                    const data = await response.json()
                    if (data.success) setBulkStats(data)
                } catch (err) {
                    console.error('Failed to fetch bulk stats:', err)
                }
            }
        }, 1000)
        return () => clearTimeout(timer)
    }, [metadata.directPath, ingestMode])

    const handleDrag = (e) => {
        e.preventDefault()
        e.stopPropagation()
        setDragActive(e.type === 'dragenter' || e.type === 'dragover')
    }

    const SUPPORTED_EXTS = ['.pdf', '.docx', '.doc', '.xlsx', '.xls', '.pptx', '.ppt', '.txt', '.csv', '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.tiff', '.tif', '.svg', '.dwg', '.dxf', '.sldprt', '.sldasm', '.slddrw', '.prt', '.asm', '.ipt', '.iam', '.catpart', '.catproduct', '.3ds', '.sat', '.fbx', '.dae', '.step', '.stp', '.iges', '.igs', '.stl', '.obj']

    const filterFiles = (files) => files.filter(f => {
        const ext = f.name.substring(f.name.lastIndexOf('.')).toLowerCase()
        return SUPPORTED_EXTS.includes(ext) && !f.name.startsWith('~')
    })

    const handleDrop = (e) => {
        e.preventDefault()
        e.stopPropagation()
        setDragActive(false)
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const newFiles = filterFiles(Array.from(e.dataTransfer.files))
            if (newFiles.length > 0) setSelectedFiles(prev => [...prev, ...newFiles])
        }
    }

    const onFileSelect = (e) => {
        if (e.target.files && e.target.files.length > 0) {
            const newFiles = filterFiles(Array.from(e.target.files))
            if (newFiles.length > 0) setSelectedFiles(prev => [...prev, ...newFiles])
        }
    }

    const handleMetaChange = (e) => {
        const { name, value } = e.target
        setMetadata(prev => ({ ...prev, [name]: value }))
    }

    const handleAIChange = (e) => {
        const { name, checked } = e.target
        setAiOptions(prev => ({ ...prev, [name]: checked }))
    }

    const startIngestion = async () => {
        setSubmitting(true)
        setNotification({ show: false, message: '', type: 'success' })
        try {
            if (ingestMode === 'standard') {
                if (selectedFiles.length === 0) return
                // Generate a batchId for all files in this upload session
                const sessionBatchId = Date.now().toString(36) + '-' + Math.random().toString(36).substr(2, 8)
                setBatchActive(sessionBatchId, {
                    autoDetect,
                    clientName: autoDetect ? null : metadata.clientName,
                    projectName: autoDetect ? null : metadata.projectName,
                    totalSelected: selectedFiles.length
                })

                let successCount = 0, failCount = 0;
                const CONCURRENCY = 5;
                const queue = [...selectedFiles];

                const uploadWorker = async () => {
                    while (queue.length > 0) {
                        const file = queue.shift();
                        const det = autoDetect ? (fileDetections[file.name + file.size] || { client: 'Unknown', project: 'Unknown' }) : null;
                        const formData = new FormData();
                        formData.append('file', file);
                        formData.append('clientName',  autoDetect ? det.client  : metadata.clientName);
                        formData.append('year', metadata.year);
                        formData.append('productName', metadata.productName);
                        formData.append('productSize', metadata.productSize);
                        formData.append('projectName', autoDetect ? det.project : metadata.projectName);
                        formData.append('keywords', metadata.keywords);
                        formData.append('batchId', sessionBatchId);
                        if (folderContext.folderId) formData.append('folderId', folderContext.folderId);
                        try {
                            const response = await fetch(getApiUrl('/api/upload'), { method: 'POST', headers: authHeaders, body: formData });
                            if (response.ok) { successCount++; }
                            else { failCount++; }
                        } catch (err) {
                            failCount++;
                            console.error('File Upload Error:', err);
                        }
                    }
                };

                const workers = Array(Math.min(CONCURRENCY, selectedFiles.length)).fill(null).map(() => uploadWorker());
                await Promise.all(workers);
                if (successCount > 0) {
                    showModal({ type: 'success', title: 'Batch Queued', message: `${successCount} assets added to the background ingestion stream.`, confirmText: 'Monitor Progress', onConfirm: closeModal })
                    setSelectedFiles([])
                    await syncUploadStatuses()
                } else if (failCount > 0) {
                    showModal({ type: 'error', title: 'Upload Failed', message: 'None of the selected files reached the backend queue.', confirmText: 'Close', onConfirm: closeModal })
                }
            } else {
                if (!metadata.directPath) return
                const response = await fetch(getApiUrl('/api/upload/process-existing'), {
                    method: 'POST',
                    headers: { ...authHeaders, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ filePath: metadata.directPath, ...metadata, ...aiOptions, folderId: folderContext.folderId || null })
                })
                const data = await response.json()
                if (response.ok) {
                    // Capture batchId returned by folder scan for batch-level progress tracking
                    if (data.batchId) setBatchActive(data.batchId, {
                        autoDetect: false,
                        clientName: metadata.clientName,
                        projectName: metadata.projectName,
                        totalSelected: data.addedFiles || data.count || 0
                    })
                    showModal({ type: 'success', title: data.mode === 'bulk' ? 'Bulk Index Initialized' : 'Asset Indexed', message: data.mode === 'bulk' ? `${data.addedFiles || data.count} assets queued for indexing.` : 'File successfully mapped to the registry.', confirmText: 'OK', showCancel: false, onConfirm: closeModal })
                    await syncUploadStatuses()
                } else {
                    showModal({ type: 'error', title: 'Mapping Failure', message: data.error || 'Server reachability failure.', confirmText: 'Close', onConfirm: closeModal })
                }
            }
        } catch (err) {
            console.error('Ingestion error:', err)
            showModal({ type: 'error', title: 'Connection Error', message: 'Unexpected failure connecting to the ingestion endpoint.', confirmText: 'Close', onConfirm: closeModal })
        } finally {
            setSubmitting(false)
        }
    }

    const executeUpload = () => {
        if (!bulkStats) return
        startIngestion()
    }

    const getFileIcon = (ext) => {
        ext = ext.toLowerCase()
        if (['xlsx', 'xls', 'csv'].includes(ext)) return <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
        if (ext === 'pdf') return <File className="w-4 h-4 text-red-400" />
        if (['doc', 'docx'].includes(ext)) return <File className="w-4 h-4 text-blue-400" />
        if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'tiff', 'tif'].includes(ext)) return <Image className="w-4 h-4 text-purple-400" />
        if (['dwg', 'dxf', 'sldprt', 'sldasm', 'slddrw', 'prt', 'asm', 'ipt', 'iam', 'catpart', 'catproduct', '3ds', 'sat', 'fbx', 'dae', 'step', 'stp', 'iges', 'igs', 'stl', 'obj'].includes(ext)) return <Cpu className="w-4 h-4 text-orange-400" />
        return <File className="w-4 h-4 text-slate-400" />
    }

    const inputCls = 'w-full bg-white border border-slate-200 rounded-lg px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all'

    return (
        <div className="max-w-6xl mx-auto space-y-6 animate-page-in">
            <ModernModal {...modal} onCancel={modal.onCancel || closeModal} />

            {/* Notification */}
            {notification.show && (
                <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] w-full max-w-md px-4">
                    <div className={`p-4 rounded-xl border shadow-lg flex items-center justify-between ${notification.type === 'success' ? 'bg-green-50 border-green-200 text-green-700' : 'bg-red-50 border-red-200 text-red-600'}`}>
                        <div className="flex items-center gap-3">
                            {notification.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                            <p className="text-sm">{notification.message}</p>
                        </div>
                        <button onClick={() => setNotification(p => ({ ...p, show: false }))} className="p-1 hover:bg-black/5 rounded-lg transition-colors">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* Page header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900">Upload</h1>
                    <p className="text-sm text-slate-500 mt-0.5">Ingest documents and assets into the knowledge base</p>
                </div>
            </div>

            {/* Folder-scoped destination banner */}
            {isFolderScoped && (
                <div className="flex items-center gap-3 p-3 rounded-xl bg-primary/5 border border-primary/20">
                    <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                        <FolderUp className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900">Uploading into a specific folder</p>
                        <p className="text-xs text-slate-500 truncate">
                            {folderContext.client && <span>{folderContext.client}</span>}
                            {folderContext.project && <span> › {folderContext.project}</span>}
                            {folderContext.folderName && <span> › {folderContext.folderName}</span>}
                            {!folderContext.folderId && <span className="text-slate-400"> (project root)</span>}
                        </p>
                    </div>
                </div>
            )}

            {/* Mode toggle */}
            <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit shadow-sm">
                {[
                    { id: 'standard', label: 'Standard Upload', icon: Upload },
                    // { id: 'bulk', label: 'Bulk Server Index', icon: Database } // Temporarily hidden for testing
                ].map(({ id, label, icon: Icon }) => (
                    <button
                        key={id}
                        onClick={() => setIngestMode(id)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${ingestMode === id ? 'bg-primary/10 text-primary' : 'text-slate-500 hover:text-slate-900'}`}
                    >
                        <Icon className="w-4 h-4" /> {label}
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Left: File ingestion */}
                <div className="lg:col-span-7 space-y-4">

                    {/* Drop zone — standard mode */}
                    {ingestMode === 'standard' && (
                        <div
                            className={`bg-slate-50 border-2 border-dashed rounded-xl transition-all duration-200 min-h-[320px] flex flex-col items-center justify-center p-8 ${
                                dragActive ? 'border-primary/60 bg-primary/5' : selectedFiles.length > 0 ? 'border-primary/30' : 'border-slate-200 hover:border-slate-300'
                            }`}
                            onDragEnter={handleDrag}
                            onDragLeave={handleDrag}
                            onDragOver={handleDrag}
                            onDrop={handleDrop}
                        >
                            {selectedFiles.length === 0 ? (
                                <>
                                    <div className="w-16 h-16 bg-white flex items-center justify-center rounded-xl border border-slate-200 mb-5 shadow-sm">
                                        <FileUp className="w-7 h-7 text-primary" />
                                    </div>
                                    <h3 className="text-sm font-semibold text-slate-900 mb-1">Drop files here</h3>
                                    <p className="text-xs text-slate-400 mb-6">PDF, DOCX, XLSX, TXT, CAD, Images — up to 5 GB per file</p>
                                    <div className="flex items-center gap-3">
                                        <button
                                            onClick={() => fileInputRef.current.click()}
                                            className="flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-white text-sm font-medium rounded-lg transition-colors"
                                        >
                                            <Plus className="w-4 h-4" /> Select Files
                                        </button>
                                        <button
                                            onClick={() => document.getElementById('folderInput').click()}
                                            className="px-4 py-2 bg-white border border-slate-200 text-slate-600 hover:text-slate-900 text-sm font-medium rounded-lg transition-colors"
                                        >
                                            Select Folder
                                        </button>
                                    </div>
                                    <input type="file" ref={fileInputRef} onChange={onFileSelect} multiple accept=".pdf,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.txt,.csv,.jpg,.jpeg,.png,.gif,.bmp,.webp,.tiff,.tif,.svg,.dwg,.dxf,.sldprt,.sldasm,.slddrw,.prt,.asm,.ipt,.iam,.catpart,.catproduct,.3ds,.sat,.fbx,.dae,.step,.stp,.iges,.igs,.stl,.obj" className="hidden" />
                                    <input id="folderInput" type="file" onChange={onFileSelect} webkitdirectory="true" directory="true" multiple className="hidden" />
                                </>
                            ) : (
                                <div className="w-full">
                                    <div className="flex items-center justify-between mb-4">
                                        <div className="flex items-center gap-2">
                                            <CheckCircle className="w-4 h-4 text-primary" />
                                            <span className="text-sm font-medium text-slate-900">{selectedFiles.length} files selected</span>
                                        </div>
                                        <button onClick={() => setSelectedFiles([])} className="flex items-center gap-1.5 text-xs text-red-500 hover:text-red-600 transition-colors">
                                            <Trash2 className="w-3.5 h-3.5" /> Clear all
                                        </button>
                                    </div>
                                    <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                                        {selectedFiles.map((file, idx) => {
                                            const det = autoDetect ? fileDetections[file.name + file.size] : null
                                            return (
                                            <div key={idx} className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-100 rounded-lg">
                                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                                    {getFileIcon(file.name.split('.').pop())}
                                                    <span className="text-xs text-slate-700 truncate">{file.name}</span>
                                                </div>
                                                {det && (
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${det.client !== 'Unknown' ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-slate-100 text-slate-400 border-slate-200'}`}>
                                                            {det.client}
                                                        </span>
                                                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium border ${det.project !== 'Unknown' ? 'bg-emerald-50 text-emerald-600 border-emerald-200' : 'bg-slate-100 text-slate-400 border-slate-200'}`}>
                                                            {det.project}
                                                        </span>
                                                    </div>
                                                )}
                                                <span className="text-xs text-slate-400 shrink-0">{(file.size / 1024).toFixed(0)} KB</span>
                                            </div>
                                            )
                                        })}
                                    </div>
                                    <button onClick={() => fileInputRef.current.click()} className="mt-3 flex items-center gap-1.5 text-xs text-primary hover:text-primary-hover transition-colors">
                                        <Plus className="w-3.5 h-3.5" /> Add more files
                                    </button>
                                    <input type="file" ref={fileInputRef} onChange={onFileSelect} multiple accept=".pdf,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.txt,.csv,.jpg,.jpeg,.png,.gif,.bmp,.webp,.tiff,.tif,.svg,.dwg,.dxf,.sldprt,.sldasm,.slddrw,.prt,.asm,.ipt,.iam,.catpart,.catproduct,.3ds,.sat,.fbx,.dae,.step,.stp,.iges,.igs,.stl,.obj" className="hidden" />
                                </div>
                            )}
                        </div>
                    )}

                    {/* Bulk server index mode */}
                    {ingestMode === 'bulk' && (
                        <div className="premium-card p-6 space-y-5">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 bg-primary/10 border border-primary/20 rounded-lg flex items-center justify-center">
                                    <Database className="w-4 h-4 text-primary" />
                                </div>
                                <div>
                                    <h3 className="text-sm font-semibold text-slate-900">Direct Server Mapping</h3>
                                    <p className="text-xs text-slate-500">Link server-side folders directly to the index</p>
                                </div>
                            </div>

                            <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg flex items-start gap-3">
                                <AlertCircle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                                <p className="text-xs text-amber-700 leading-relaxed">
                                    {window.location.hostname !== 'localhost'
                                        ? "Connected via remote node. The path must be valid on the SERVER's disk, not your local machine."
                                        : 'Input a folder path from this machine to scan for documents.'}
                                </p>
                            </div>

                            <div className="space-y-2">
                                <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                    <HardDrive className="w-3.5 h-3.5" /> Server folder path
                                </label>
                                <input
                                    type="text"
                                    name="directPath"
                                    value={metadata.directPath}
                                    onChange={handleMetaChange}
                                    autoFocus
                                    className={`${inputCls} font-mono`}
                                    placeholder={window.location.hostname !== 'localhost' ? 'e.g. C:/Data/Files (on server)' : 'e.g. D:/Documents/Projects'}
                                />
                                <p className="text-xs text-slate-500 leading-relaxed">
                                    Direct indexing links files from the server's drive. Ideal for large repositories where the source path must be preserved.
                                </p>
                            </div>
                        </div>
                    )}

                    {/* Progress bar */}
                    {uploading && (
                        <div className="premium-card p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />
                                    <span className="text-xs text-slate-500">{ingestMode === 'standard' ? 'Uploading assets…' : 'Indexing in progress…'}</span>
                                </div>
                                <span className="text-xs font-medium text-primary font-mono">{uploadProgress}%</span>
                            </div>
                            <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-primary transition-all duration-700" style={{ width: `${uploadProgress}%` }} />
                            </div>
                            {queueStatus.total > 0 && (
                                <div className="flex items-center gap-5">
                                    <span className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-1.5 h-1.5 rounded-full bg-amber-400" />{queueStatus.pending + queueStatus.processing} queued</span>
                                    <span className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-1.5 h-1.5 rounded-full bg-primary" />{queueStatus.completed} done</span>
                                    <span className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-1.5 h-1.5 rounded-full bg-red-400" />{queueStatus.failed} failed</span>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Ingestion Status — overall batch progress */}
                    {batchSummary && batchSummary.total > 0 && (
                        <div className="premium-card p-4 space-y-3">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Sparkles className="w-3.5 h-3.5 text-primary" />
                                    <span className="text-xs font-semibold text-slate-700">Ingestion Status</span>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="text-xs font-bold text-primary">{batchSummary.progress}%</span>
                                    <button
                                        onClick={() => { clearBatch(); syncUploadStatuses() }}
                                        className="text-slate-400 hover:text-red-500 transition-colors"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            </div>
                            <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-primary rounded-full transition-all duration-500" style={{ width: `${batchSummary.progress}%` }} />
                            </div>
                            <div className="flex items-center gap-5">
                                <span className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-1.5 h-1.5 rounded-full bg-amber-400" />{batchSummary.pending} pending</span>
                                <span className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-1.5 h-1.5 rounded-full bg-blue-400" />{batchSummary.processing} processing</span>
                                <span className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-1.5 h-1.5 rounded-full bg-primary" />{batchSummary.completed} done</span>
                                <span className="flex items-center gap-1.5 text-[11px] text-slate-500"><span className="w-1.5 h-1.5 rounded-full bg-red-400" />{batchSummary.failed} failed</span>
                            </div>
                            {batchSummary.failedFiles?.length > 0 && (
                                <details className="border border-red-100 rounded-lg overflow-hidden">
                                    <summary className="px-3 py-2 text-[11px] text-red-600 font-medium cursor-pointer bg-red-50 hover:bg-red-100 transition-colors flex items-center gap-1.5">
                                        <AlertCircle className="w-3 h-3" />
                                        {batchSummary.failedFiles.length} file{batchSummary.failedFiles.length > 1 ? 's' : ''} failed
                                    </summary>
                                    <ul className="divide-y divide-slate-100 max-h-36 overflow-y-auto">
                                        {batchSummary.failedFiles.map((f, i) => (
                                            <li key={i} className="px-3 py-2">
                                                <p className="text-[11px] text-slate-700 font-medium truncate">{f.name}</p>
                                                {f.error && <p className="text-[10px] text-red-500 mt-0.5 truncate">{f.error}</p>}
                                            </li>
                                        ))}
                                    </ul>
                                </details>
                            )}
                            {batchSummary.pending === 0 && batchSummary.processing === 0 && (
                                <div className="flex items-center gap-1.5 text-[11px] text-emerald-600">
                                    <CheckCircle className="w-3 h-3" /> All files processed
                                </div>
                            )}
                        </div>
                    )}

                    {/* Submit button */}
                    <button
                        onClick={executeUpload}
                        disabled={submitting || (ingestMode === 'standard' ? selectedFiles.length === 0 : !metadata.directPath)}
                        className={`w-full py-3 flex items-center justify-center gap-2 text-sm font-medium rounded-lg transition-all ${
                            (!submitting && (ingestMode === 'standard' ? selectedFiles.length > 0 : metadata.directPath))
                                ? 'bg-primary hover:bg-primary-hover text-white'
                                : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed'
                        }`}
                    >
                        {submitting ? <><Loader2 className="w-4 h-4 animate-spin" /> Dispatching…</> : <><CheckCircle className="w-4 h-4" /> Start Ingestion</>}
                    </button>

                    {/* File type distribution */}
                    {bulkStats && (
                        <div className="premium-card p-4">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    <BarChart3 className="w-4 h-4 text-slate-400" />
                                    <span className="text-xs font-medium text-slate-700">File Distribution</span>
                                </div>
                                <span className="text-xs text-slate-400">{bulkStats.totalFiles} total</span>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {Object.entries(bulkStats.counts).map(([ext, count]) => (
                                    <div key={ext} className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                                        {getFileIcon(ext)} {ext.toUpperCase()}: {count}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Error log */}
                    {queueStatus.failed > 0 && (
                        <div className="premium-card overflow-hidden">
                            <button
                                onClick={() => setShowErrorLog(!showErrorLog)}
                                className="w-full flex items-center justify-between px-4 py-3 hover:bg-slate-50 transition-colors"
                            >
                                <div className="flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4 text-red-500" />
                                    <span className="text-xs font-medium text-red-500">{queueStatus.failed} failed</span>
                                </div>
                                <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${showErrorLog ? 'rotate-90' : ''}`} />
                            </button>
                            {showErrorLog && failedFilesLog.length > 0 && (
                                <div className="border-t border-slate-100 divide-y divide-slate-100 max-h-48 overflow-y-auto">
                                    {failedFilesLog.map((f, i) => (
                                        <div key={i} className="px-4 py-2.5">
                                            <p className="text-xs text-slate-700 truncate font-medium">{f.name || f.fileName || 'Unknown File'}</p>
                                            <p className="text-xs text-red-500/70 truncate mt-0.5">{f.error || 'Processing failed.'}</p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* Right: Metadata form — 6 fields only */}
                <div className="lg:col-span-5">
                    {/* Auto Detect / Manual Enter toggle */}
                    <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit shadow-sm mb-4">
                        {[
                            { id: false, label: 'Manual Enter', icon: Tag },
                            { id: true,  label: 'Auto Detect',  icon: Sparkles }
                        ].map(({ id, label, icon: Icon }) => (
                            <button
                                key={String(id)}
                                onClick={() => setAutoDetect(id)}
                                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors ${autoDetect === id ? 'bg-primary/10 text-primary' : 'text-slate-500 hover:text-slate-900'}`}
                            >
                                <Icon className="w-4 h-4" /> {label}
                            </button>
                        ))}
                    </div>

                    <div className="premium-card p-5 space-y-4">
                        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
                            <Tag className="w-4 h-4 text-slate-400" />
                            <h3 className="text-sm font-semibold text-slate-900">Document Details</h3>
                        </div>

                        {/* Client Name */}
                        <div className="space-y-1.5">
                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                <User className="w-3.5 h-3.5" /> Client Name
                                {autoDetect && <span className="text-primary font-normal">(auto)</span>}
                            </label>
                            <input
                                name="clientName"
                                value={metadata.clientName}
                                onChange={handleMetaChange}
                                disabled={autoDetect}
                                className={autoDetect ? `${inputCls} opacity-50 cursor-not-allowed bg-slate-50` : inputCls}
                                placeholder={autoDetect ? 'Determined automatically per file' : 'e.g. Tesla Inc'}
                            />
                        </div>

                        {/* Year */}
                        <div className="space-y-1.5">
                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                <Hash className="w-3.5 h-3.5" /> Year
                            </label>
                            <input
                                name="year"
                                value={metadata.year}
                                onChange={handleMetaChange}
                                className={inputCls}
                                placeholder="e.g. 2024"
                                maxLength={4}
                            />
                        </div>

                        {/* Product Name */}
                        <div className="space-y-1.5">
                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                <Briefcase className="w-3.5 h-3.5" /> Product Name
                            </label>
                            <input
                                name="productName"
                                value={metadata.productName}
                                onChange={handleMetaChange}
                                className={inputCls}
                                placeholder="e.g. Paint Booth"
                            />
                        </div>

                        {/* Product Size */}
                        <div className="space-y-1.5">
                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                <Layout className="w-3.5 h-3.5" /> Product Size
                            </label>
                            <input
                                name="productSize"
                                value={metadata.productSize}
                                onChange={handleMetaChange}
                                className={inputCls}
                                placeholder="e.g. 3 HP, 500L, 2000x1000mm"
                            />
                        </div>

                        {/* Project */}
                        <div className="space-y-1.5">
                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                <Shield className="w-3.5 h-3.5" /> Project
                                {autoDetect && <span className="text-primary font-normal">(auto)</span>}
                            </label>
                            <input
                                name="projectName"
                                value={metadata.projectName}
                                onChange={handleMetaChange}
                                disabled={autoDetect}
                                className={autoDetect ? `${inputCls} opacity-50 cursor-not-allowed bg-slate-50` : inputCls}
                                placeholder={autoDetect ? 'Determined automatically per file' : 'e.g. Project Alpha'}
                            />
                        </div>

                        {/* Keywords — free-form blank textarea */}
                        <div className="space-y-1.5">
                            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                <StickyNote className="w-3.5 h-3.5" /> Keywords
                                <span className="text-slate-400 font-normal">(from client)</span>
                            </label>
                            <textarea
                                name="keywords"
                                value={metadata.keywords}
                                onChange={handleMetaChange}
                                className={`${inputCls} resize-none h-24`}
                                placeholder="Enter any keywords, terms, or notes provided by the client…"
                            />
                        </div>

                        {/* AI options */}
                        <div className="pt-3 border-t border-slate-100 space-y-3">
                            <div className="flex items-center gap-2 mb-2">
                                <Cpu className="w-4 h-4 text-slate-400" />
                                <h4 className="text-xs font-semibold text-slate-600 uppercase tracking-wider">AI Processing</h4>
                            </div>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { key: 'processForAI', label: 'Semantic Index', icon: HardDrive },
                                    { key: 'generateSummary', label: 'AI Summary', icon: StickyNote },
                                    { key: 'ocrOption', label: 'OCR Extract', icon: Image }
                                ].map(opt => (
                                    <label key={opt.key} className="flex items-center gap-2.5 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer hover:border-primary/30 hover:bg-primary/5 transition-all group">
                                        <input
                                            type="checkbox"
                                            name={opt.key}
                                            checked={aiOptions[opt.key]}
                                            onChange={handleAIChange}
                                            className="w-3.5 h-3.5 accent-primary"
                                        />
                                        <span className="text-xs text-slate-500 group-hover:text-slate-700 transition-colors">{opt.label}</span>
                                    </label>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

        </div>
    )
}

export default EnterpriseUpload
