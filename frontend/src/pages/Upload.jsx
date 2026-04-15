import React, { useState, useRef } from 'react'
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
    ArrowLeft,
    FileSpreadsheet,
    Database,
    Shield,
    Users,
    Layers,
    Cpu,
    Loader2,
    Trash2,
    Layout,
    StickyNote,
    BarChart3,
    Clock,
    Plus,
    ShieldCheck,
    Image,
    Search
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { getApiUrl } from '../config/apiConfig'
import ModernModal from '../components/ModernModal'


const EnterpriseUpload = () => {
    const navigate = useNavigate()
    const fileInputRef = useRef(null)
    const [ingestMode, setIngestMode] = useState('standard') // 'standard' or 'bulk'
    const [dragActive, setDragActive] = useState(false)
    const [uploading, setUploading] = useState(false)
    const [processedFiles, setProcessedFiles] = useState([])
    
    // Multi-file state for Standard Mode
    const [selectedFiles, setSelectedFiles] = useState([])
    
    const [notification, setNotification] = useState({ show: false, message: '', type: 'success' })
    
    // Metadata state
    const [metadata, setMetadata] = useState({
        directPath: '', // For Bulk Mode
        clientName: '',
        projectName: '',
        department: 'Engineering',
        author: 'System Admin',
        docType: 'Technical Document',
        confidentiality: 'Internal',
        tags: '',
        quotationNumber: ''
    })

    // AI Options
    const [aiOptions, setAiOptions] = useState({
        processForAI: true,
        autoMetadata: false,
        generateSummary: true,
        ocrOption: false
    })
    
    // Progress & Stats State
    const [uploadProgress, setUploadProgress] = useState(0)
    const [bulkStats, setBulkStats] = useState(null)
    const [queueStatus, setQueueStatus] = useState(null)
    const [failedFilesLog, setFailedFilesLog] = useState([])
    const [showErrorLog, setShowErrorLog] = useState(false)
    const [modal, setModal] = useState({ isOpen: false, type: 'alert', title: '', message: '', placeholder: '', confirmText: '', cancelText: '', onConfirm: () => {}, onCancel: () => {} })

    const showModal = (config) => setModal({ ...config, isOpen: true });
    const closeModal = () => setModal(prev => ({ ...prev, isOpen: false }));
    const pollingRef = useRef(null);

    // [RESURRECTION LOGIC] Check for active background tasks on mount
    React.useEffect(() => {
        const checkInitialStatus = async () => {
            try {
                const response = await fetch(getApiUrl('/api/upload/bulk-queue-status'), {
                    headers: { 'ngrok-skip-browser-warning': '1' }
                });
                const data = await response.json();
                if (data.success && (data.counts.pending > 0 || data.counts.processing > 0)) {
                    console.log("[SYSTEM] Resuming process visibility: ", data.counts);
                    setUploading(true);
                    setQueueStatus(data.counts);
                    const progress = data.counts.total > 0 
                        ? Math.round(((data.counts.completed + data.counts.failed) / data.counts.total) * 100) 
                        : 0;
                    setUploadProgress(progress);
                    startBulkPolling(); // Restart monitoring
                }
            } catch (err) {
                console.error('Initial status check failed:', err);
            }
        };

        checkInitialStatus();
        return () => {
            if (pollingRef.current) clearInterval(pollingRef.current);
        };
    }, []);
    
    // Auto-calculate stats when files are selected in Standard Mode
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

    // Fetch stats for Bulk Mode when path changes
    React.useEffect(() => {
        const timer = setTimeout(async () => {
            if (ingestMode === 'bulk' && metadata.directPath) {
                try {
                    const response = await fetch(getApiUrl('/api/upload/bulk-stats'), {
                        method: 'POST',
                        headers: { 
                            'Content-Type': 'application/json',
                            'ngrok-skip-browser-warning': '1'
                        },
                        body: JSON.stringify({ filePath: metadata.directPath })
                    })
                    const data = await response.json()
                    if (data.success) {
                        setBulkStats(data)
                    }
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
        setDragActive(e.type === "dragenter" || e.type === "dragover")
    }

    const SUPPORTED_EXTS = ['.pdf', '.docx', '.doc', '.xlsx', '.xls', '.pptx', '.ppt', '.txt', '.csv', '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.webp', '.tiff', '.tif', '.svg', '.dwg', '.dxf', '.step', '.stp', '.iges', '.igs', '.stl', '.obj'];
    const filterFiles = (files) => {
        return files.filter(f => {
            const ext = f.name.substring(f.name.lastIndexOf('.')).toLowerCase();
            return SUPPORTED_EXTS.includes(ext) && !f.name.startsWith('~'); // skip temporary lock files
        });
    }

    const handleDrop = (e) => {
        e.preventDefault()
        e.stopPropagation()
        setDragActive(false)
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            const newFiles = filterFiles(Array.from(e.dataTransfer.files));
            if (newFiles.length > 0) setSelectedFiles(prev => [...prev, ...newFiles]);
        }
    }

    const onFileSelect = (e) => {
        if (e.target.files && e.target.files.length > 0) {
            const newFiles = filterFiles(Array.from(e.target.files));
            if (newFiles.length > 0) setSelectedFiles(prev => [...prev, ...newFiles]);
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
        setUploading(true)
        setUploadProgress(0)
        setNotification({ show: false, message: '', type: 'success' })
        setProcessedFiles([])

        try {
            if (ingestMode === 'standard') {
                if (selectedFiles.length === 0) return
                
                // Standard Multi-file Sequential Upload
                const delay = ms => new Promise(res => setTimeout(res, ms));
                let successCount = 0;
                let failCount = 0;

                for (let i = 0; i < selectedFiles.length; i++) {
                    // Small delay to prevent ngrok free tier rate-limiting on parallel connections
                    if (i > 0) await delay(350);

                    const file = selectedFiles[i]
                    const formData = new FormData()
                    formData.append('file', file)
                    
                    Object.keys(metadata).forEach(key => {
                        formData.append(key, metadata[key])
                    })

                    try {
                        const xhr = new XMLHttpRequest();
                        xhr.open('POST', getApiUrl('/api/upload'), true);
                        xhr.setRequestHeader('ngrok-skip-browser-warning', '1');
                        
                        xhr.upload.onprogress = (e) => {
                            if (e.lengthComputable) {
                                const fileProgress = (e.loaded / e.total) * 100;
                                const overallProgress = Math.round(((i * 100) + fileProgress) / selectedFiles.length);
                                setUploadProgress(overallProgress);
                            }
                        };

                        const response = await new Promise((resolve, reject) => {
                            xhr.onload = () => {
                                try {
                                    resolve({ ok: xhr.status >= 200 && xhr.status < 300, data: JSON.parse(xhr.responseText) });
                                } catch(e) {
                                    resolve({ ok: xhr.status >= 200 && xhr.status < 300, data: {} });
                                }
                            };
                            xhr.onerror = () => reject(new Error('Upload failed'));
                            xhr.send(formData);
                        });

                        const data = response.data;
                    if (response.ok) {
                        successCount++;
                        setProcessedFiles(prev => [...prev, { name: file.name, status: 'queued' }])
                    } else {
                        failCount++;
                        setProcessedFiles(prev => [...prev, { name: file.name, status: 'failed', error: data.error }])
                    }
                } catch (err) {
                    failCount++;
                    console.error('File Upload Error:', err);
                    setProcessedFiles(prev => [...prev, { name: file.name, status: 'failed', error: 'Neural Link Loss' }])
                }
            }

            if (successCount > 0) {
                showModal({
                    type: 'success',
                    title: 'Standard Batch Queued',
                    message: `${successCount} assets added to the background ingestion stream.`,
                    confirmText: 'Monitor Progress',
                    onConfirm: closeModal
                });
                setSelectedFiles([])
                startBulkPolling() // Start monitoring the shared queue
            }
            } else {
                // Bulk Server Side Indexing
                if (!metadata.directPath) return
                const response = await fetch(getApiUrl('/api/upload/process-existing'), {
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'ngrok-skip-browser-warning': '1'
                    },
                    body: JSON.stringify({
                        filePath: metadata.directPath,
                        ...metadata,
                        ...aiOptions
                    })
                })
                const data = await response.json()
                if (response.ok) {
                    if (data.mode === 'bulk') {
                        setProcessedFiles([{ 
                            name: metadata.directPath, 
                            status: 'success', 
                            message: `Bulk Ingest Protocol Active: ${data.addedFiles} files identified and queued.` 
                        }])
                        showModal({
                            type: 'success',
                            title: 'Bulk Protocol Initialized',
                            message: `Source folder mapped. ${data.addedFiles} assets queued for neural indexing.`,
                            confirmText: 'Monitor Progress',
                            showCancel: false,
                            onConfirm: closeModal
                        });
                        
                        // Start Polling for Bulk Progress
                        startBulkPolling()
                    } else {
                        setProcessedFiles([{ name: metadata.directPath, status: 'success', chunks: 1 }])
                        showModal({
                            type: 'success',
                            title: 'Asset Indexed',
                            message: 'Direct server asset successfully mapped to the registry.',
                            confirmText: 'Acknowledge',
                            showCancel: false,
                            onConfirm: closeModal
                        });
                        setUploadProgress(100)
                    }
                } else {
                    setProcessedFiles([{ name: metadata.directPath, status: 'failed', error: data.error }])
                    showModal({
                        type: 'error',
                        title: 'Mapping Failure',
                        message: data.error || 'Server reachability failure.',
                        confirmText: 'Close',
                        onConfirm: closeModal
                    });
                }
            }
        } catch (err) {
            console.error('Ingestion error:', err)
            showModal({
                type: 'error',
                title: 'Neural Link Loss',
                message: 'Unexpected communication failure with the ingestion endpoint.',
                confirmText: 'Retry Connection',
                onConfirm: closeModal
            });
        } finally {
            if (ingestMode === 'standard') setUploading(false)
        }
    }

    const executeUpload = async () => {
        if (!bulkStats) return;

        let fileSummary = `Neural Scanner identified ${bulkStats.totalFiles} assets for ingestion:\n`;
        for (const [ext, count] of Object.entries(bulkStats.counts)) {
            fileSummary += `• ${count} × ${ext.toUpperCase()}\n`;
        }

        showModal({
            type: 'confirm',
            title: 'Confirm Ingestion Batch',
            message: `${fileSummary}\nInitialize secure ingestion protocol for this batch?`,
            confirmText: 'Start Ingestion',
            onCancel: closeModal,
            onConfirm: () => {
                closeModal();
                startIngestion();
            }
        });
    }

    const startBulkPolling = (client = metadata.clientName, project = metadata.projectName) => {
        if (pollingRef.current) clearInterval(pollingRef.current);
        
        pollingRef.current = setInterval(async () => {
            try {
                // Use provided filters or fallback to global status
                const url = (client || project) 
                    ? getApiUrl(`/api/upload/bulk-queue-status?client=${client}&project=${project}`)
                    : getApiUrl('/api/upload/bulk-queue-status');

                const response = await fetch(url, {
                    headers: { 'ngrok-skip-browser-warning': '1' }
                });
                const data = await response.json();
                if (data.success) {
                    setQueueStatus(data.counts);
                    setFailedFilesLog(data.failedFiles || []);
                    const progress = data.counts.total > 0 
                        ? Math.round(((data.counts.completed + data.counts.failed) / data.counts.total) * 100) 
                        : 0;
                    setUploadProgress(progress);
                    
                    if (progress >= 100 || (data.counts.pending === 0 && data.counts.processing === 0)) {
                        clearInterval(pollingRef.current);
                        pollingRef.current = null;
                        setUploading(false);
                    }
                }
            } catch (err) {
                console.error('Polling error:', err);
                clearInterval(pollingRef.current);
                pollingRef.current = null;
                setUploading(false);
            }
        }, 3000);
    };

    const getFileIcon = (ext) => {
        ext = ext.toLowerCase()
        if (['xlsx', 'xls', 'csv'].includes(ext)) return <FileSpreadsheet className="w-5 h-5 text-emerald-500" />
        if (ext === 'pdf') return <File className="w-5 h-5 text-red-500" />
        if (['doc', 'docx'].includes(ext)) return <File className="w-5 h-5 text-blue-500" />
        if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'tiff', 'tif'].includes(ext)) return <Image className="w-5 h-5 text-purple-500" />
        if (['dwg', 'dxf', 'step', 'stp', 'iges', 'igs', 'stl', 'obj'].includes(ext)) return <Cpu className="w-5 h-5 text-orange-500" />
        return <File className="w-5 h-5 text-slate-400" />
    }

    return (
        <div className="max-w-7xl mx-auto py-12 px-6 animate-page-in relative">
            <ModernModal {...modal} onCancel={modal.onCancel || closeModal} />
            {/* Notification HUD */}
            {notification.show && (
                <div className={`fixed top-12 left-1/2 -translate-x-1/2 z-[100] w-full max-w-xl animate-scale-in`}>
                   <div className={`p-5 rounded-[2rem] border shadow-2xl flex items-center justify-between ${
                       notification.type === 'success' 
                       ? 'bg-emerald-50 border-emerald-100 text-emerald-900' 
                       : 'bg-red-50 border-red-100 text-red-900'
                   }`}>
                       <div className="flex items-center gap-4">
                           <div className={`w-10 h-10 flex items-center justify-center rounded-2xl ${
                               notification.type === 'success' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'
                           }`}>
                               {notification.type === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                           </div>
                           <p className="text-[11px] font-black uppercase tracking-tight">{notification.message}</p>
                       </div>
                       <button 
                           onClick={() => setNotification(prev => ({ ...prev, show: false }))}
                           className="w-10 h-10 flex items-center justify-center rounded-2xl hover:bg-black/5 transition-all"
                       >
                           <X className="w-4 h-4" />
                       </button>
                   </div>
                </div>
            )}

            {/* Header Area */}
            <div className="flex items-center justify-between mb-12">
                <div>
                    <div className="flex items-center gap-2 mb-3">
                        <div className="w-8 h-8 bg-primary/20 flex items-center justify-center rounded-lg border border-primary/30">
                            <Layers className="w-4 h-4 text-primary" />
                        </div>
                        <span className="text-[10px] font-black text-primary uppercase tracking-[0.4em]">Inbound Ingestion Engine</span>
                    </div>
                    <h1 className="text-5xl font-black text-slate-900 tracking-tighter mb-4">Enterprise Container Registry</h1>
                    <p className="text-slate-500 text-sm max-w-2xl font-medium uppercase tracking-tight leading-relaxed italic">Coordinate high-volume document ingestion into specialized client containers with automated neural indexing.</p>
                </div>
                <button 
                    onClick={() => navigate('/admin')}
                    className="group px-8 py-4 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-[10px] font-black text-slate-600 hover:text-slate-900 shadow-sm uppercase tracking-widest transition-all rounded-button flex items-center gap-3"
                >
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" /> Back to Console
                </button>
            </div>

            {/* Ingestion Mode Toggle */}
            <div className="flex items-center gap-4 mb-10 p-1.5 bg-slate-100/50 border border-slate-200 rounded-3xl w-fit">
                <button 
                    onClick={() => setIngestMode('standard')}
                    className={`flex items-center gap-3 px-8 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all ${
                        ingestMode === 'standard' 
                        ? 'bg-primary text-white shadow-lg shadow-primary/20' 
                        : 'text-slate-500 hover:bg-white hover:text-slate-900'
                    }`}
                >
                    <Upload className="w-4 h-4" /> Standard Upload
                </button>
                <button 
                    onClick={() => setIngestMode('bulk')}
                    className={`flex items-center gap-3 px-8 py-3.5 rounded-2xl text-[10px] font-black uppercase tracking-widest transition-all ${
                        ingestMode === 'bulk' 
                        ? 'bg-primary text-white shadow-lg shadow-primary/20' 
                        : 'text-slate-500 hover:bg-white hover:text-slate-900'
                    }`}
                >
                    <Database className="w-4 h-4" /> Bulk Server Index
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
                {/* Left Side: File Ingestion */}
                <div className="lg:col-span-12 xl:col-span-7 space-y-8">
                    {ingestMode === 'standard' ? (
                        <div 
                            className={`premium-card p-12 bg-white border-2 border-dashed transition-all duration-300 relative group min-h-[400px] flex flex-col items-center justify-center rounded-[3rem] ${
                                dragActive ? 'border-primary bg-primary/5 scale-[0.99] shadow-inner' : 'border-slate-200 hover:border-primary/40'
                            } ${selectedFiles.length > 0 ? 'border-primary/60' : ''}`}
                            onDragEnter={handleDrag}
                            onDragLeave={handleDrag}
                            onDragOver={handleDrag}
                            onDrop={handleDrop}
                        >
                            {selectedFiles.length === 0 ? (
                                <>
                                    <div className="w-20 h-20 bg-slate-50 flex items-center justify-center rounded-[2.5rem] border border-slate-100 mb-8 group-hover:scale-110 group-hover:bg-primary/5 transition-all shadow-sm">
                                        <FileUp className="w-8 h-8 text-slate-400 group-hover:text-primary" />
                                    </div>
                                    <h3 className="text-xl font-black text-slate-800 uppercase tracking-tighter mb-2">Drop local documents here</h3>
                                    <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest mb-8">PDF, DOCX, PPTX, XLSX, TXT, CAD, IMAGES (MAX 100MB)</p>
                                    <div className="flex flex-col sm:flex-row items-center gap-4">
                                        <button 
                                            onClick={() => fileInputRef.current.click()}
                                            className="px-10 py-4 bg-slate-900 text-white text-[10px] font-black uppercase tracking-[0.2em] rounded-2xl hover:bg-primary transition-all shadow-lg"
                                        >
                                            Select Files
                                        </button>
                                        <button 
                                            onClick={() => document.getElementById('folderInput').click()}
                                            className="px-10 py-4 bg-white border border-slate-200 text-slate-700 text-[10px] font-black uppercase tracking-[0.2em] rounded-2xl hover:bg-slate-50 hover:border-slate-300 transition-all shadow-sm"
                                        >
                                            Select Folder
                                        </button>
                                    </div>
                                    <input 
                                        type="file" 
                                        ref={fileInputRef} 
                                        onChange={onFileSelect} 
                                        multiple
                                        accept=".pdf,.docx,.doc,.xlsx,.xls,.pptx,.ppt,.txt,.csv,.jpg,.jpeg,.png,.gif,.bmp,.webp,.tiff,.tif,.svg,.dwg,.dxf,.step,.stp,.iges,.igs,.stl,.obj"
                                        className="hidden" 
                                    />
                                    <input 
                                        id="folderInput"
                                        type="file" 
                                        onChange={onFileSelect} 
                                        webkitdirectory="true"
                                        directory="true"
                                        multiple
                                        className="hidden" 
                                    />
                                </>
                            ) : (
                                <div className="text-center animate-scale-in w-full max-w-md">
                                    <div className="w-24 h-24 bg-primary/10 flex items-center justify-center rounded-[3rem] border-2 border-primary/20 mx-auto mb-8 shadow-sm">
                                        <CheckCircle className="w-10 h-10 text-primary" />
                                    </div>
                                    <h3 className="text-3xl font-black text-slate-900 uppercase tracking-tighter mb-2">{selectedFiles.length} Files Selected</h3>
                                    <p className="text-[10px] text-primary font-black uppercase tracking-widest mb-8">Linked & Ready for Batch Ingestion</p>
                                    
                                    <div className="max-h-32 overflow-y-auto mb-8 pr-2 custom-scrollbar">
                                        {selectedFiles.map((file, idx) => (
                                            <div key={idx} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl mb-2 border border-slate-100">
                                                <span className="text-[10px] font-bold text-slate-700 truncate max-w-[200px]">{file.name}</span>
                                                <span className="text-[9px] text-slate-400 uppercase">{(file.size / 1024).toFixed(0)} KB</span>
                                            </div>
                                        ))}
                                    </div>

                                    <button 
                                        onClick={() => setSelectedFiles([])}
                                        className="flex items-center gap-2 mx-auto text-[9px] font-black text-red-500 uppercase tracking-widest hover:text-red-700 transition-colors"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" /> Purge Selection
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : ingestMode === 'bulk' && (
                        <div className="premium-card p-12 bg-white border border-slate-200 shadow-sm relative overflow-hidden rounded-[3rem] animate-scale-in">
                            <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 -mr-32 -mt-32 rounded-full pointer-events-none" />
                            
                            <div className="flex items-center gap-6 mb-10 pb-10 border-b border-slate-100">
                                <div className="w-16 h-16 bg-primary/10 flex items-center justify-center border border-primary/20 rounded-2xl shadow-sm">
                                    <Database className="w-8 h-8 text-primary" />
                                </div>
                                <div className="flex-1">
                                    <h2 className="text-3xl font-black text-slate-800 uppercase tracking-tighter leading-none mb-2">Direct Mapping</h2>
                                    <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest">Connect server-side disk arrays to neural registry.</p>
                                </div>
                            </div>

                            <div className="space-y-6 relative z-10">
                                <div className="p-6 bg-amber-50 border border-amber-100 rounded-3xl flex items-start gap-4">
                                    <div className="w-10 h-10 bg-amber-100 flex items-center justify-center rounded-xl text-amber-600 flex-shrink-0">
                                        <AlertCircle className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <p className="text-[11px] font-black text-amber-900 uppercase tracking-tight mb-1">Architecture Warning: Neural Node Access Required</p>
                                        <p className="text-[10px] text-amber-700/80 font-bold uppercase tracking-widest leading-relaxed">
                                            {window.location.hostname !== 'localhost' 
                                                ? "You are connected via a remote node (Ngrok). The path below must be a folder valid on the SERVER'S disk, NOT your local computer's drive."
                                                : "Input a folder path from this machine's directory structure to scan for documentation."}
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2 px-1">
                                        <HardDrive className="w-3 h-3 text-primary" /> 
                                        Server Root / Folder URI
                                    </label>
                                    <input 
                                        type="text"
                                        name="directPath"
                                        value={metadata.directPath}
                                        onChange={handleMetaChange}
                                        autoFocus
                                        className="w-full bg-slate-50 border border-slate-200 p-6 text-sm text-slate-900 rounded-[2rem] focus:border-primary/50 focus:ring-4 focus:ring-primary/10 outline-none shadow-inner font-mono transition-all placeholder:text-slate-400"
                                        placeholder={window.location.hostname !== 'localhost' ? "Ex: C:/Data/Files (on Server Machine)" : "Ex: D:/user1/Desktop/Documents"}
                                    />
                                    <p className="text-[10px] text-slate-600 font-bold leading-relaxed uppercase tracking-tighter italic px-2">
                                        Direct indexing bypasses the web stream to link files directly from the server's drive. Ideal for multi-gigabyte repositories where source location must be preserved.
                                    </p>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Primary Actions & Status (RELOCATED TO LEFT) */}
                    <div className="space-y-6 pt-4 border-t border-slate-100">
                        {uploading && (
                            <div className="space-y-3 animate-scale-in">
                                <div className="flex items-center justify-between px-2">
                                    <div className="flex items-center gap-2">
                                        <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />
                                        <span className="text-[10px] font-black text-slate-600 uppercase tracking-widest italic animate-pulse">
                                            {ingestMode === 'standard' ? 'Streaming Assets...' : 'Neural Indexing In Progress...'}
                                        </span>
                                    </div>
                                    <span className="text-[10px] font-bold text-primary font-mono">{uploadProgress}%</span>
                                </div>
                                <div className="h-4 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                                    <div 
                                        className="h-full bg-primary transition-all duration-700 ease-out relative"
                                        style={{ width: `${uploadProgress}%` }}
                                    >
                                        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent animate-shimmer" />
                                    </div>
                                </div>
                                {queueStatus && (
                                    <div className="flex items-center justify-center gap-6 mt-2">
                                        <div className="flex items-center gap-1.5">
                                            <div className="w-1.5 h-1.5 bg-amber-400 rounded-full" />
                                            <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest">{queueStatus.pending + queueStatus.processing} Queueing</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <div className="w-1.5 h-1.5 bg-emerald-500 rounded-full" />
                                            <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest">{queueStatus.completed} Ready</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <div className="w-1.5 h-1.5 bg-red-500 rounded-full" />
                                            <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest">{queueStatus.failed} Rejected</span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        <div className="space-y-4 pt-2">
                            <button 
                                onClick={executeUpload}
                                disabled={uploading || (ingestMode === 'standard' ? selectedFiles.length === 0 : !metadata.directPath)}
                                className={`w-full py-7 font-black text-[11px] uppercase tracking-[0.4em] transition-all flex items-center justify-center gap-4 rounded-3xl shadow-xl ${
                                    (!uploading && (ingestMode === 'standard' ? selectedFiles.length > 0 : metadata.directPath))
                                    ? 'bg-primary text-white hover:bg-primary-hover shadow-primary/30 hover:-translate-y-1 scale-[1.01]'
                                    : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                                }`}
                            >
                                {uploading ? (
                                    <>
                                        <Loader2 className="w-6 h-6 animate-spin" /> {uploadProgress < 100 ? `${uploadProgress}% Committing...` : 'Finalizing Registry...'}
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle className="w-6 h-6" /> Execute Secure Ingest
                                    </>
                                )}
                            </button>
                            <p className="text-[9px] text-center text-slate-500 font-bold uppercase tracking-[0.2em]">Priority Secure Node Ingestion Active</p>
                        </div>
                    </div>


                    {/* Detail Stats HUD (Post-Action) */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {bulkStats && (
                            <div className="p-6 bg-slate-50 border border-slate-100 rounded-3xl h-full">
                                <div className="flex items-center justify-between mb-4">
                                    <div className="flex items-center gap-2">
                                        <BarChart3 className="w-4 h-4 text-primary" />
                                        <span className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Distribution</span>
                                    </div>
                                    <span className="text-[10px] font-black text-primary px-2 py-1 bg-white rounded-lg border border-primary/20">{bulkStats.totalFiles} Units</span>
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {Object.entries(bulkStats.counts).map(([ext, count]) => (
                                        <div key={ext} className="px-3 py-1.5 bg-white border border-slate-100 rounded-xl text-[9px] font-bold text-slate-700 uppercase flex items-center gap-2">
                                            {getFileIcon(ext)} {ext}: {count}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        {queueStatus && queueStatus.failed > 0 && (
                            <div 
                                onClick={() => setShowErrorLog(!showErrorLog)}
                                className={`p-6 bg-white border border-red-100 rounded-3xl cursor-pointer hover:shadow-md transition-all h-full flex flex-col justify-between ${showErrorLog ? 'ring-2 ring-red-100' : ''}`}
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <AlertCircle className="w-4 h-4 text-red-500" />
                                        <span className="text-[10px] font-black text-red-900 uppercase">Anomalies</span>
                                    </div>
                                    <span className="text-xl font-black text-red-600">{queueStatus.failed}</span>
                                </div>
                                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-tighter mt-4 flex items-center justify-between">
                                    {showErrorLog ? 'Hide detailed audit' : 'Click to analyze failures'}
                                    <ChevronRight className={`w-3 h-3 ${showErrorLog ? 'rotate-90' : ''}`} />
                                </p>
                            </div>
                        )}
                    </div>

                    {showErrorLog && failedFilesLog.length > 0 && (
                        <div className="p-6 bg-red-50/30 border border-red-100 rounded-3xl animate-scale-in">
                            <h4 className="text-[10px] font-black text-red-900 uppercase mb-4 tracking-widest">Critical Rejection Log</h4>
                            <div className="space-y-2 max-h-40 overflow-y-auto pr-2 custom-scrollbar">
                                {failedFilesLog.map((f, i) => (
                                    <div key={i} className="p-3 bg-white border border-red-50 rounded-xl">
                                        <span className="text-[10px] font-black text-slate-800 uppercase block truncate">{f.name}</span>
                                        <p className="text-[9px] font-bold text-slate-500 italic uppercase truncate">{f.error || 'System rejection.'}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                {/* Right Side: Metadata & Intelligence */}
                <div className="lg:col-span-12 xl:col-span-5 space-y-8">
                    <div className="premium-card p-10 bg-white border border-slate-200 shadow-sm relative overflow-hidden">
                        <div className="flex items-center gap-3 mb-10 relative z-10">
                            <Shield className="w-5 h-5 text-primary" />
                            <h3 className="text-xs font-black text-slate-800 uppercase tracking-[0.3em]">Governance & Logic Mapping</h3>
                        </div>

                        {/* Metadata HUD */}
                        <div className="space-y-8 relative z-10">
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5"><User className="w-3 h-3" /> Target Client Container</label>
                                    <input 
                                        name="clientName" value={metadata.clientName} onChange={handleMetaChange}
                                        className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 outline-none shadow-sm uppercase font-bold tracking-tight transition-all placeholder:text-slate-400" 
                                        placeholder="Ex: TESLA INC / TOYOTA"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5"><Briefcase className="w-3 h-3" /> Project ID</label>
                                    <input 
                                        name="projectName" value={metadata.projectName} onChange={handleMetaChange}
                                        className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 outline-none shadow-sm uppercase font-bold tracking-tight transition-all placeholder:text-slate-400" 
                                        placeholder="Ex: PROJECT X"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5"><Shield className="w-3 h-3" /> Security Level</label>
                                    <select 
                                        name="confidentiality" value={metadata.confidentiality} onChange={handleMetaChange}
                                        className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 outline-none shadow-sm uppercase font-bold tracking-tight transition-all"
                                    >
                                        <option>Public</option>
                                        <option>Internal</option>
                                        <option>Confidential</option>
                                        <option>Priority Zero</option>
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5"><User className="w-3 h-3" /> Author / Owner</label>
                                    <input 
                                        name="author" value={metadata.author} onChange={handleMetaChange}
                                        className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 outline-none shadow-sm uppercase font-bold tracking-tight transition-all placeholder:text-slate-400" 
                                        placeholder="Enter staff name..."
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5"><Hash className="w-3 h-3" /> Quotation # / Ref Code</label>
                                    <input 
                                        name="quotationNumber" value={metadata.quotationNumber} onChange={handleMetaChange}
                                        className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 outline-none shadow-sm uppercase font-bold tracking-tight transition-all placeholder:text-slate-400" 
                                        placeholder="Ex: QN-2024-X"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-slate-500 uppercase tracking-[0.2em] flex items-center gap-1.5"><Tag className="w-3 h-3" /> Global Metadata Tags</label>
                                <input 
                                    name="tags" value={metadata.tags} onChange={handleMetaChange}
                                    className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 outline-none shadow-sm uppercase font-bold tracking-tight transition-all placeholder:text-slate-400" 
                                    placeholder="Enter comma separated tags..."
                                />
                            </div>

                            {/* AI Intelligence Toggle HUD */}
                            <div className="pt-8 border-t border-slate-200 space-y-6 relative z-10">
                                <div className="flex items-center gap-2 mb-4">
                                    <Cpu className="w-4 h-4 text-primary" />
                                    <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Neural Logic Streams</h4>
                                </div>
                                
                                <div className="grid grid-cols-2 gap-4">
                                    {[
                                        { key: 'processForAI', label: 'Semantic Indexing', icon: HardDrive },
                                        { key: 'generateSummary', label: 'AI Summarization', icon: StickyNote },
                                        { key: 'autoMetadata', label: 'Meta Reasoning', icon: Layout },
                                        { key: 'ocrOption', label: 'OCR Extraction', icon: Image }
                                    ].map(opt => (
                                        <label key={opt.key} className="flex items-center gap-3 p-4 bg-slate-50 border border-slate-200 shadow-sm hover:border-primary/40 hover:bg-white transition-all rounded-2xl cursor-pointer group">
                                            <input 
                                                type="checkbox" 
                                                name={opt.key} 
                                                checked={aiOptions[opt.key]} 
                                                onChange={handleAIChange}
                                                className="w-4 h-4 accent-primary" 
                                            />
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-black text-slate-600 group-hover:text-primary transition-colors uppercase tracking-tight">{opt.label}</span>
                                            </div>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Ingestion Results Visualization */}
            {processedFiles.length > 0 && (
                <div className="mt-16 space-y-8 animate-scale-in">
                    <div className="flex items-center justify-between border-b border-slate-200 pb-8">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-primary/10 flex items-center justify-center rounded-2xl border border-primary/20">
                                <Sparkles className="w-6 h-6 text-primary" />
                            </div>
                             <h3 className="text-2xl font-black text-slate-900 uppercase tracking-tighter leading-none">Ingestion Summary</h3>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {processedFiles.map((res, i) => (
                            <div key={i} className={`p-8 border-2 rounded-[3rem] bg-white shadow-xl transition-all hover:-translate-y-2 ${
                                res.status === 'success' ? 'border-primary/20 hover:border-primary/60 shadow-primary/5' : 'border-red-100 hover:border-red-300'
                            }`}>
                                <div className="flex items-start justify-between mb-6">
                                    <div className="flex items-center gap-3">
                                        <div className={`p-2 rounded-xl ${res.status === 'success' ? 'bg-primary/10 text-primary' : 'bg-red-50 text-red-500'}`}>
                                            {res.status === 'success' ? <CheckCircle className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
                                        </div>
                                        <p className="text-sm font-black text-slate-800 truncate max-w-[180px] uppercase tracking-tight">{res.name}</p>
                                    </div>
                                </div>
                                <div className="p-4 bg-slate-50 border border-slate-100 rounded-2xl">
                                    <p className="text-[10px] font-bold text-slate-600 italic leading-snug uppercase tracking-tight">
                                        {res.status === 'success' ? `Successfully indexed into specialized client container.` : res.message || res.error}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    )
}

export default EnterpriseUpload
