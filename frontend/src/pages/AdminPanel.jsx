import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
    Plus,
    Check,
    Search,
    Filter,
    MoreVertical,
    Trash2,
    Edit,
    ExternalLink,
    ShieldCheck,
    Database,
    HardDrive,
    FilePlus,
    FileText,
    Users,
    Briefcase,
    Settings,
    LayoutGrid,
    Target,
    ListChecks,
    UploadCloud,
    AlertCircle,
    Activity,
    Tags,
    FolderKanban,
    Image,
    Box,
    FileCode,
    X,
    Eye
} from 'lucide-react'
import { getApiUrl } from '../config/apiConfig'
import ModernModal from '../components/ModernModal'

const StatBox = ({ label, value, sub, progress, stagger }) => (
    <div className={`premium-card p-6 group stagger-${stagger} animate-page-in opacity-0 fill-mode-forwards relative overflow-hidden bg-white shadow-sm border border-slate-200`}>
        <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 -mr-12 -mt-12 rounded-full group-hover:bg-primary/10 transition-colors" />
        <div className="relative z-10">
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-4 group-hover:text-primary transition-colors flex items-center gap-2">
                <span className="w-1 h-1 bg-primary rounded-full animate-pulse" />
                {label}
            </p>
            <div className="flex items-end justify-between mb-4">
                <h3 className="text-4xl font-extrabold text-slate-900 tracking-tighter group-hover:scale-110 transition-transform origin-left drop-shadow-sm">{value}</h3>
                <span className="text-xs font-bold text-primary italic bg-primary/10 px-2 py-0.5 rounded border border-primary/20">{sub}</span>
            </div>
            <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                <div className="h-full bg-gradient-to-r from-primary to-secondary transition-all duration-1000 group-hover:shadow-[0_0_10px_rgba(88,164,115,0.3)]" style={{ width: `${progress}%` }} />
            </div>
        </div>
    </div>
)

const CapabilityItem = ({ icon: Icon, label, onClick }) => (
    <button
        onClick={onClick}
        className="flex items-center gap-3 px-6 py-3.5 bg-white border border-slate-200 hover:bg-slate-50 hover:border-primary/50 text-slate-600 hover:text-primary transition-all group active:scale-95 shadow-sm hover:shadow-md animate-scale-in rounded-xl"
    >
        <Icon className="w-4 h-4 text-primary group-hover:scale-110 group-hover:rotate-12 transition-transform" />
        <span className="text-[10px] font-black uppercase tracking-[0.2em]">{label}</span>
    </button>
)

const PreviewModal = ({ doc, onClose }) => {
    const fileExt = doc.name.split('.').pop().toLowerCase();
    const isRenderable = ['pdf', 'txt', 'jpg', 'jpeg', 'png', 'gif'].includes(fileExt);
    const [viewMode, setViewMode] = useState(isRenderable ? 'original' : 'neural');
    
    if (!doc) return null;

    const fileUrl = getApiUrl(`/api/upload/preview?path=${encodeURIComponent(doc.path)}`);

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 md:p-8 animate-fade-in">
            <div className="absolute inset-0 bg-slate-900/40 cursor-pointer" onClick={onClose} />

            <div className="relative w-full h-full glass-panel !rounded-[3rem] border-slate-200 overflow-hidden shadow-2xl animate-scale-in flex flex-col bg-white">
                <div className="flex items-center justify-between px-12 py-8 border-b border-slate-200 z-10 bg-slate-50/80">
                    <div className="flex items-center gap-6">
                        <div className="w-14 h-14 bg-primary/10 flex items-center justify-center border border-primary/20 rounded-2xl shadow-sm">
                            <FileText className="w-7 h-7 text-primary" />
                        </div>
                        <div>
                            <h2 className="text-2xl font-black text-slate-900 uppercase tracking-tighter leading-tight">{doc.name}</h2>
                            <div className="flex gap-4 mt-1">
                                <button onClick={() => setViewMode('original')} className={`text-[9px] font-black uppercase tracking-widest ${viewMode === 'original' ? 'text-primary' : 'text-slate-500 hover:text-slate-700'} transition-all`}>Original Identity</button>
                                <span className="text-slate-300">|</span>
                                <button onClick={() => setViewMode('neural')} className={`text-[9px] font-black uppercase tracking-widest ${viewMode === 'neural' ? 'text-primary' : 'text-slate-500 hover:text-slate-700'} transition-all`}>Neural Extraction</button>
                            </div>
                        </div>
                    </div>
                    <div className="flex gap-4">
                        <button onClick={() => window.open(fileUrl, '_blank')} className="p-4 bg-primary/10 border border-primary/20 text-primary hover:bg-primary hover:text-white transition-all rounded-2xl shadow-sm group" title="Open In New Tab"><ExternalLink className="w-5 h-5" /></button>
                        <button onClick={onClose} className="p-4 bg-red-50 text-red-500 border border-red-200 hover:bg-red-500 hover:text-white hover:border-red-500 transition-all shadow-sm rounded-2xl group hover:rotate-90" title="Close"><X className="w-5 h-5" /></button>
                    </div>
                </div>
                <div className="flex-1 w-full overflow-hidden bg-slate-100 relative">
                    {viewMode === 'original' ? (
                        isRenderable ? (
                            <iframe src={fileUrl} className="w-full h-full border-none bg-white" title="Document Preview" />
                        ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center p-12 text-center bg-slate-50">
                                <div className="w-24 h-24 bg-primary/10 flex items-center justify-center rounded-[2rem] border border-primary/20 mb-8 shadow-sm">
                                    <Activity className="w-10 h-10 text-primary animate-pulse" />
                                </div>
                                <h3 className="text-xl font-black text-slate-900 uppercase tracking-widest mb-4">Native Preview Unavailable</h3>
                                <p className="text-xs text-slate-500 font-bold uppercase tracking-widest max-w-md leading-relaxed">Engineering formats like <span className="text-primary">.{fileExt.toUpperCase()}</span> cannot be rendered natively. Switch to <span className="text-primary underline">Neural Extraction</span> to view the decentralized intelligence audit for this asset.</p>
                                <button onClick={() => setViewMode('neural')} className="mt-8 px-10 py-4 bg-primary text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-primary-hover shadow-sm transition-all">Activate Neural View</button>
                            </div>
                        )
                    ) : (
                        <div className="w-full h-full p-12 overflow-y-auto custom-scrollbar bg-white">
                            <div className="max-w-4xl mx-auto bg-slate-50 border border-slate-200 p-12 rounded-[3rem] shadow-sm">
                                <div className="prose prose-slate max-w-none">
                                    <pre className="text-slate-700 font-medium leading-relaxed whitespace-pre-wrap font-mono text-sm border-l-2 border-primary/30 pl-8 py-2">{doc.extractedText || "No neural data available for this resource."}</pre>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
                <div className="px-12 py-6 bg-slate-50/80 border-t border-slate-200 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-2 h-2 bg-primary rounded-full animate-ping" />
                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-[0.3em]">Neural Stream: Connected</span>
                    </div>
                </div>
            </div>
        </div>
    );
};


const AdminPanel = () => {
    const navigate = useNavigate()
    const [view, setView] = useState('recent') 
    const [documents, setDocuments] = useState([])
    const [pendingWorks, setPendingWorks] = useState([])
    const [stats, setStats] = useState({ docs: 0, clients: 0, projects: 0 })
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [selectedCategory, setSelectedCategory] = useState('All')
    const [searchQuery, setSearchQuery] = useState('')
    const [isSyncing, setIsSyncing] = useState(false)
    const [isProcessingBulk, setIsProcessingBulk] = useState(false)
    const [bulkStats, setBulkStats] = useState({ total: 0, pending: 0, processing: 0, completed: 0, failed: 0, totalDocs: 0 })
    const [selectedDoc, setSelectedDoc] = useState(null)
    const [systemStatus, setSystemStatus] = useState({ metrics: {}, health: {} })
    const [modal, setModal] = useState({ isOpen: false, type: 'alert', title: '', message: '', placeholder: '', confirmText: '', cancelText: '', onConfirm: () => {}, onCancel: () => {} })
    const [logs, setLogs] = useState([])

    const categories = ['All', 'Documents', 'Images', 'CAD']

    const getFileIcon = (name) => {
        const ext = name.split('.').pop().toLowerCase()
        if (['jpg', 'jpeg', 'png'].includes(ext)) return Image
        if (['dwg', 'dxf', 'sldprt', 'sldasm', 'slddrw', 'step', 'stp', 'iges', 'igs', 'stl'].includes(ext)) return Box
        if (['pdf', 'doc', 'docx', 'txt'].includes(ext)) return FileText
        if (['xls', 'xlsx', 'csv'].includes(ext)) return Database
        return FileText
    }

    const filteredDocuments = documents.filter(doc => {
        const matchesCategory = selectedCategory === 'All' || doc.tags.some(t => t.toLowerCase() === selectedCategory.toLowerCase())
        const matchesSearch = doc.name.toLowerCase().includes(searchQuery.toLowerCase()) || doc.client.toLowerCase().includes(searchQuery.toLowerCase()) || doc.project.toLowerCase().includes(searchQuery.toLowerCase())
        return matchesCategory && matchesSearch
    })

    const showModal = (config) => setModal({ ...config, isOpen: true });
    const closeModal = () => setModal(prev => ({ ...prev, isOpen: false }));

    const fetchBulkStatus = async () => {
        try {
            const response = await fetch(getApiUrl('/api/admin/processing-status'));
            const data = await response.json();
            setBulkStats(data);
            if (isProcessingBulk && data.pending === 0 && data.processing === 0 && data.total > 0) {
                setIsProcessingBulk(false); fetchDocuments();
            }
        } catch (e) { console.error('Status fetch error:', e); }
    };

    const fetchPendingWorks = async () => {
        try {
            const response = await fetch(getApiUrl('/api/admin/pending-works'))
            const data = await response.json()
            setPendingWorks(data)
        } catch (error) { console.error('Fetch pending works error:', error) }
    }

    const fetchSystemStatus = async () => {
        try {
            const response = await fetch(getApiUrl('/api/admin/system-status'))
            const data = await response.json()
            setSystemStatus(data)
        } catch (error) { console.error('Fetch system status error:', error) }
    }

    const fetchLogs = async () => {
        try {
            const response = await fetch(getApiUrl('/api/admin/logs'))
            const data = await response.json()
            setLogs(data)
        } catch (error) { console.error('Fetch logs error:', error) }
    }

    const fetchDocuments = async () => {
        try {
            const response = await fetch(getApiUrl('/api/documents'))
            const data = await response.json()
            setDocuments(data)
            const uniqueClients = new Set(data.map(d => d.client)).size
            const uniqueProjects = new Set(data.map(d => d.project)).size
            setStats({ docs: data.length, clients: uniqueClients, projects: uniqueProjects })
        } catch (error) { console.error('Fetch error:', error) }
    }

    useEffect(() => {
        fetchDocuments(); fetchSystemStatus(); fetchLogs();
        const interval = setInterval(() => { fetchSystemStatus(); fetchLogs(); fetchBulkStatus(); }, 3000)
        return () => clearInterval(interval)
    }, [])

    useEffect(() => {
        if (view === 'failed' || view === 'process') {
            fetchPendingWorks();
            const interval = setInterval(fetchPendingWorks, 2000);
            return () => clearInterval(interval);
        }
    }, [view]);

    const handleReset = async () => {
        showModal({
            type: 'confirm', title: 'System Wipe Protocol', message: '⚠️ CRITICAL: This operation will permanently incinerate all documents, vector embeddings, and history. This action is irreversible.', confirmText: 'Initialize Wipe', onCancel: closeModal,
            onConfirm: () => {
                showModal({
                    type: 'prompt', title: 'Authority Verification', message: 'Please enter your Authority Password to authorize the system-wide data purge.', placeholder: 'Enter Authority Password', confirmText: 'Verify & Purge', onCancel: closeModal,
                    onConfirm: async (password) => {
                        closeModal(); if (!password) return;
                        try {
                            const response = await fetch(getApiUrl('/api/admin/reset-database'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) });
                            const data = await response.json();
                            if (response.ok) {
                                showModal({ type: 'success', title: 'Protocol Executed', message: 'System Reset Complete. Repository is now empty.', confirmText: 'Acknowledged', showCancel: false, onConfirm: closeModal });
                                fetchDocuments(); fetchSystemStatus(); fetchLogs();
                            } else {
                                showModal({ type: 'error', title: 'Authorization Failure', message: `Reset Failed: ${data.error}`, confirmText: 'Try Again', onConfirm: closeModal });
                            }
                        } catch (error) {
                            showModal({ type: 'error', title: 'Engine Failure', message: 'Connection error during system reset payload delivery.', confirmText: 'Close', onConfirm: closeModal });
                        }
                    }
                });
            }
        });
    };

    const handleSync = async () => {
        setIsSyncing(true);
        try {
            const response = await fetch(getApiUrl('/api/sync'), { method: 'POST' });
            const data = await response.json();
            if (data.success) {
                showModal({ type: 'success', title: 'Sync Synchronization Complete', message: `Repository integrity verified. Purged ${data.purgedCount} orphaned assets from the neural database.`, confirmText: 'Acknowledge', showCancel: false, onConfirm: closeModal });
                fetchDocuments();
            } else {
                showModal({ type: 'error', title: 'Sync engine stalled', message: `Database synchronization failed: ${data.error}`, confirmText: 'Close', onConfirm: closeModal });
            }
        } catch (error) {
            showModal({ type: 'error', title: 'Neural Link Loss', message: 'Failed to establish connection with the Synchronization engine.', confirmText: 'Retry Connection', onConfirm: closeModal });
        } finally { setIsSyncing(false); }
    }

    const handleBulkProcess = async () => {
        showModal({
            type: 'prompt', title: 'Bulk Ingestion Engine', message: 'Provide the absolute server-side directory path to initialize the neural scanning sequence.', placeholder: 'e.g., C:/Data/Assets', confirmText: 'Scan Directory', onCancel: closeModal,
            onConfirm: async (folderPath) => {
                if (!folderPath) { closeModal(); return; }
                try {
                    const previewResponse = await fetch(getApiUrl('/api/admin/preview-folder'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folderPath }) });
                    const previewData = await previewResponse.json();
                    if (!previewResponse.ok) {
                        showModal({ type: 'error', title: 'Scanner Collision', message: `Folder Scan Error: ${previewData.error || previewData.details}`, confirmText: 'Close', onConfirm: closeModal }); return;
                    }
                    if (previewData.totalFiles === 0) {
                        showModal({ type: 'error', title: 'Zero Assets Found', message: 'The specified directory contains no compatible ingestion targets.', confirmText: 'Acknowledge', onConfirm: closeModal }); return;
                    }
                    let fileSummary = `Neural Scanner identified ${previewData.totalFiles} assets:\n`;
                    for (const [ext, count] of Object.entries(previewData.counts)) { fileSummary += `• ${count} × ${ext.toUpperCase()}\n`; }
                    showModal({
                        type: 'confirm', title: 'Confirm Ingestion Batch', message: `${fileSummary}\nInitialize ingestion protocol for this batch?`, confirmText: 'Start Ingestion', onCancel: closeModal,
                        onConfirm: async () => {
                            closeModal(); setIsProcessingBulk(true);
                            try {
                                const response = await fetch(getApiUrl('/api/admin/process-folder'), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folderPath }) });
                                const data = await response.json();
                                if (response.ok) {
                                    showModal({ type: 'success', title: 'Sequence Initialized', message: `Ingestion Protocol Active: ${data.addedFiles} assets queued for vectorization.`, confirmText: 'Monitor Progress', showCancel: false, onConfirm: closeModal });
                                } else {
                                    showModal({ type: 'error', title: 'Engine Stalled', message: `Scanning Failure: ${data.error}`, confirmText: 'Close', onConfirm: closeModal }); setIsProcessingBulk(false);
                                }
                            } catch (error) {
                                showModal({ type: 'error', title: 'Network Severed', message: 'Bulk Processing Engine Unreachable. Critical status check recommended.', confirmText: 'Close', onConfirm: closeModal }); setIsProcessingBulk(false);
                            }
                        }
                    });
                } catch (e) {
                    showModal({ type: 'error', title: 'API Outage', message: 'Unexpected communication failure with the scanning endpoint.', confirmText: 'Close', onConfirm: closeModal });
                }
            }
        });
    }


    return (
        <div className="animate-page-in opacity-0 fill-mode-forwards pb-12 w-full overflow-x-hidden">
            <div className="max-w-5xl mx-auto px-6">
                <div className="flex items-center justify-between mb-8 animate-sidebar-in">
                    <div>
                        <h1 className="text-3xl font-black text-slate-900 tracking-tighter uppercase italic">Authority Hub</h1>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.4em] mt-1">Enterprise Admin Protocol v2.4</p>
                    </div>
                    <div className="flex gap-4">
                        <button onClick={handleReset} className="px-6 py-2.5 bg-white border border-red-200 text-red-500 hover:bg-red-50 text-[10px] font-black uppercase tracking-widest rounded-xl shadow-sm transition-all flex items-center gap-2 group"><Trash2 className="w-3.5 h-3.5 group-hover:rotate-12 transition-transform" />Clear Repository</button>
                        <button onClick={() => navigate('/settings')} className="p-2.5 bg-white border border-slate-200 text-slate-400 hover:text-slate-900 rounded-xl shadow-sm transition-all"><Settings className="w-5 h-5" /></button>
                    </div>
                </div>

                <div className="mb-10 animate-sidebar-in">
                    <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-slate-400 mb-4 ml-2">Core Action Flow</h2>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="premium-card glass-panel p-6 bg-white/80 border border-slate-200 shadow-sm rounded-3xl flex flex-col justify-between group hover:-translate-y-1 hover:glow-primary transition-all">
                            <div className="flex items-center justify-between mb-8">
                                <div className="w-12 h-12 bg-blue-50 text-blue-500 rounded-[1.2rem] flex items-center justify-center group-hover:bg-blue-500 group-hover:text-white transition-colors shadow-sm"><UploadCloud className="w-6 h-6" /></div>
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-2 py-1 rounded-md">Step 1</span>
                            </div>
                            <div>
                                <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-1">Ingest Assets</h3>
                                <p className="text-[10px] text-slate-500 font-bold leading-relaxed mb-6">Upload new documents into the enterprise pipeline.</p>
                                <button onClick={() => navigate('/upload')} className="w-full py-4 bg-slate-50 border border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-600 hover:bg-blue-50 hover:text-blue-600 hover:border-blue-200 transition-all rounded-2xl shadow-sm">Open Uploader</button>
                            </div>
                        </div>
                        <div className="premium-card glass-panel p-6 bg-white/80 border border-slate-200 shadow-sm rounded-3xl flex flex-col justify-between group hover:-translate-y-1 transition-all">
                            <div className="flex items-center justify-between mb-8">
                                <div className="w-12 h-12 bg-amber-50 text-amber-500 rounded-[1.2rem] flex items-center justify-center group-hover:bg-amber-500 group-hover:text-white transition-colors shadow-sm">{isProcessingBulk ? <HardDrive className="w-6 h-6 animate-spin" /> : <HardDrive className="w-6 h-6" />}</div>
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-2 py-1 rounded-md">Step 2</span>
                            </div>
                            <div>
                                <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-1">Neural Processing</h3>
                                <p className="text-[10px] text-slate-500 font-bold leading-relaxed mb-6">Extract text and generate vector embeddings.</p>
                                <button onClick={handleBulkProcess} className={`w-full py-4 border text-[10px] font-black uppercase tracking-widest rounded-2xl shadow-sm transition-all ${isProcessingBulk ? 'bg-amber-50 border-amber-200 text-amber-600' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-amber-50 hover:text-amber-600 hover:border-amber-200'}`}>{isProcessingBulk ? 'Processing Queue...' : 'Trigger Bulk Engine'}</button>
                            </div>
                        </div>
                        <div className="premium-card glass-panel p-6 bg-white/80 border border-slate-200 shadow-sm rounded-3xl flex flex-col justify-between group hover:-translate-y-1 hover:glow-primary transition-all">
                            <div className="flex items-center justify-between mb-8">
                                <div className="w-12 h-12 bg-primary/10 text-primary rounded-[1.2rem] flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors shadow-sm">{isSyncing ? <Database className="w-6 h-6 animate-pulse" /> : <Database className="w-6 h-6" />}</div>
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest bg-slate-50 px-2 py-1 rounded-md">Step 3</span>
                            </div>
                            <div>
                                <h3 className="text-sm font-black text-slate-800 uppercase tracking-widest mb-1">Sync Vector DB</h3>
                                <p className="text-[10px] text-slate-500 font-bold leading-relaxed mb-6">Validate database consistency and purge ghost files.</p>
                                <button onClick={handleSync} className={`w-full py-4 border text-[10px] font-black uppercase tracking-widest rounded-2xl shadow-sm transition-all ${isSyncing ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-primary/10 hover:text-primary hover:border-primary/30'}`}>{isSyncing ? 'Syncing...' : 'Force Global Sync'}</button>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-4 md:grid-cols-2 gap-4 mb-6">
                    <StatBox label="Repository Health" value={`${systemStatus?.metrics?.processedDocs || 0}/${systemStatus?.metrics?.totalDocs || 0}`} sub="PROCESSED" progress={((systemStatus?.metrics?.processedDocs || 0) / (systemStatus?.metrics?.totalDocs || 1)) * 100} stagger="stagger-1" />
                    <StatBox label="Pending Actions" value={systemStatus?.metrics?.pendingDocs || 0} sub="QUEUE" progress={(systemStatus?.metrics?.pendingDocs > 0) ? 100 : 0} stagger="stagger-2" />
                    <StatBox label="Query Volume" value={systemStatus?.metrics?.queryCount || 0} sub="TODAY" progress={100} stagger="stagger-3" />
                    <StatBox label="Vector Anomalies" value={systemStatus?.metrics?.failedDocs || 0} sub="FAILED" progress={(systemStatus?.metrics?.failedDocs > 0) ? 100 : 0} stagger="stagger-4" />
                </div>

                <div className="flex flex-wrap items-center justify-between p-5 bg-white border border-slate-200 rounded-3xl mb-12 shadow-sm animate-fade-in relative overflow-hidden">
                    <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 -mr-16 -mt-16 rounded-full blur-2xl pointer-events-none" />
                    <div className="flex flex-wrap items-center gap-8 relative z-10 text-primary">
                        <div className="flex items-center gap-3">
                            <span className="relative flex h-3 w-3"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" /><span className="relative inline-flex rounded-full h-3 w-3 bg-primary" /></span>
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-700">LLM Status: <span className="text-primary ml-1">{systemStatus?.health?.llm || 'Booting...'}</span></span>
                        </div>
                        <div className="w-px h-6 bg-slate-200" />
                        <div className="flex items-center gap-3">
                            <span className={`relative flex h-3 w-3`}><span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${systemStatus?.health?.vectorDb === 'Synced' ? 'bg-primary' : 'bg-amber-400'} opacity-75`} /><span className={`relative inline-flex rounded-full h-3 w-3 ${systemStatus?.health?.vectorDb === 'Synced' ? 'bg-primary' : 'bg-amber-400'}`} /></span>
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-700">Vector DB: <span className={`${systemStatus?.health?.vectorDb === 'Synced' ? 'text-primary' : 'text-amber-500'} ml-1`}>{systemStatus?.health?.vectorDb || 'Booting...'}</span></span>
                        </div>
                    </div>
                    <div className="relative z-10"><button onClick={() => navigate('/settings')} className="p-3 bg-slate-50 text-slate-500 hover:text-slate-900 border border-slate-200 hover:border-slate-300 rounded-xl transition-all shadow-sm" title="Advanced Settings"><Settings className="w-4 h-4" /></button></div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 mb-12 animate-page-in stagger-4 opacity-0 fill-mode-forwards">
                    <div className="lg:col-span-3">
                        <div className="flex gap-4 mb-4">
                            {categories.map(cat => (<button key={cat} onClick={() => setSelectedCategory(cat)} className={`flex items-center gap-2 px-6 py-2.5 text-[10px] font-black uppercase tracking-widest transition-all rounded-full border shadow-sm ${selectedCategory === cat ? 'bg-primary border-primary text-white shadow-md shadow-primary/20' : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'}`}>{cat}</button>))}
                        </div>
                        <div className="flex gap-4 mb-8 border-b border-slate-200 pb-6">
                            {[{ id: 'recent', label: 'Recent Log', icon: ListChecks }, { id: 'failed', label: 'Failed Log', icon: AlertCircle }, { id: 'process', label: 'Other Process', icon: Activity }].map(tab => (
                                <button key={tab.id} onClick={() => setView(tab.id)} className={`flex items-center gap-2 px-6 py-2.5 text-[10px] font-black uppercase tracking-widest transition-all rounded-full border shadow-sm ${view === tab.id ? 'bg-primary text-white border-primary shadow-md shadow-primary/20' : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50'}`}><tab.icon className="w-3.5 h-3.5" /> {tab.label}</button>
                            ))}
                        </div>
                        <div className="premium-card overflow-hidden bg-white shadow-sm border border-slate-200">
                            <div className="p-6 border-b border-slate-200 flex items-center justify-between bg-slate-50 relative">
                                <h3 className="text-[10px] font-black text-slate-800 uppercase tracking-[0.2em] flex items-center gap-2 relative z-10 text-primary">
                                    {view === 'recent' ? <ListChecks className="w-3.5 h-3.5 animate-pulse" /> : view === 'failed' ? <AlertCircle className="w-3.5 h-3.5 animate-pulse" /> : <Activity className="w-3.5 h-3.5 animate-pulse" />}
                                    {view === 'recent' ? 'Registry Success Flow' : view === 'failed' ? 'Anomaly Audit Registry' : 'Neural Queue Pipeline'}
                                </h3>
                                <div className="flex gap-4 relative z-10 text-primary">
                                    <div className="relative group">
                                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 group-focus-within:text-primary transition-colors" />
                                        <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder={`Filter logs...`} className="bg-white border border-slate-200 py-2.5 pl-9 pr-4 text-[10px] text-slate-900 outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all uppercase font-black tracking-widest w-64 rounded-xl shadow-sm placeholder:text-slate-400" />
                                    </div>
                                    <button className="p-2.5 bg-white border border-slate-200 text-slate-500 hover:text-slate-900 hover:bg-slate-50 hover:border-slate-300 rounded-xl shadow-sm transition-all active:scale-95"><Filter className="w-4 h-4" /></button>
                                    {view === 'failed' && pendingWorks.filter(w => w.status === 'failed').length > 0 && (
                                        <button onClick={async () => {
                                            try { await fetch(getApiUrl('/api/admin/clear-errors'), { method: 'POST' }); fetchPendingWorks(); } catch(e){} 
                                        }} className="px-4 py-2.5 bg-white border border-red-200 text-red-500 hover:bg-red-50 hover:border-red-300 rounded-xl shadow-sm transition-all active:scale-95 flex items-center gap-2 group"><Trash2 className="w-4 h-4 group-hover:rotate-12 transition-transform" /> <span className="text-[10px] font-black uppercase tracking-widest hidden md:block">Purge Audit</span></button>
                                    )}
                                </div>
                            </div>
                            <div className="overflow-x-auto custom-scrollbar">
                                {view === 'recent' ? (
                                    <table className="w-full text-left border-collapse min-w-[800px] bg-white text-slate-900">
                                        <thead><tr className="bg-slate-50"><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200">Asset Record</th><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200">Entity Path</th><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200 text-right">Commit Date</th></tr></thead>
                                        <tbody>{filteredDocuments.filter(d => d.status === 'Indexed' || d.status === 'Success').map((doc) => (<tr key={doc.id} className="border-b border-slate-100 hover:bg-slate-50 transition-all group/row"><td className="px-6 py-5"><div className="flex items-center gap-3"><div className="w-9 h-9 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center border border-emerald-100">{React.createElement(getFileIcon(doc.name), { className: "w-4 h-4" })}</div><div><p className="text-[10px] font-black text-slate-900 uppercase tracking-tight">{doc.name}</p><p className="text-[8px] text-slate-400 font-bold uppercase tracking-widest">{doc.docType}</p></div></div></td><td className="px-6 py-5 text-[9px] font-bold text-slate-500 uppercase tracking-widest italic">{doc.client} // {doc.project}</td><td className="px-6 py-5 text-right text-[9px] font-black text-slate-400 font-mono italic">{new Date(doc.createdAt).toLocaleString()}</td></tr>))}</tbody>
                                    </table>
                                ) : view === 'failed' ? (
                                    <table className="w-full text-left border-collapse min-w-[800px] bg-white text-slate-900">
                                        <thead><tr className="bg-slate-50"><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200">Anomaly Target</th><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200">Neural Error Trace</th><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200 text-right">Timestamp</th></tr></thead>
                                        <tbody>{pendingWorks.filter(w => w.status === 'failed').map((work) => (<tr key={work.id} className="border-b border-red-50 hover:bg-red-50/30 transition-all"><td className="px-6 py-5 font-black text-[10px] text-red-900 uppercase italic tracking-tight">{work.file_name}</td><td className="px-6 py-5 text-red-600 text-[9px] font-bold uppercase tracking-widest leading-relaxed italic">{work.error_message || 'NEURAL_EMBEDDING_MISMATCH'}</td><td className="px-6 py-5 text-right text-[9px] font-black text-slate-400 font-mono italic">{new Date(work.updated_at).toLocaleString()}</td></tr>))}{pendingWorks.filter(w => w.status === 'failed').length === 0 && (<tr><td colSpan="3" className="px-6 py-20 text-center text-[10px] font-black text-slate-300 uppercase tracking-[0.3em]">No registry anomalies detected</td></tr>)}</tbody>
                                    </table>
                                ) : (
                                    <table className="w-full text-left border-collapse min-w-[800px] bg-white text-slate-900">
                                        <thead><tr className="bg-slate-50"><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200">Task ID</th><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200">Process Context</th><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200">Status</th><th className="px-6 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest border-b border-slate-200 text-right">Added</th></tr></thead>
                                        <tbody>{pendingWorks.map((work) => (<tr key={work.id} className="border-b border-slate-100 hover:bg-slate-50 transition-all group/row"><td className="px-6 py-5 text-[9px] font-mono font-black text-slate-400 italic">#TASK-{work.id}</td><td className="px-6 py-5 text-[10px] font-black text-slate-800 uppercase tracking-widest">{work.file_name || 'System Broadcast'}</td><td className="px-6 py-5"><span className={`px-3 py-1 text-[8px] font-black uppercase rounded-lg border leading-none inline-block ${work.status === 'processing' ? 'bg-amber-50 text-amber-600 border-amber-100 animate-pulse' : work.status === 'failed' ? 'bg-red-50 text-red-600 border-red-100' : 'bg-emerald-50 text-emerald-600 border-emerald-100'}`}>{work.status}</span></td><td className="px-6 py-5 text-right text-[9px] font-black text-slate-400 font-mono italic">{new Date(work.created_at).toLocaleString()}</td></tr>))}</tbody>
                                    </table>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-1">
                        <div className="premium-card p-6 bg-white border border-slate-200 shadow-sm rounded-3xl h-full flex flex-col relative overflow-hidden min-h-[500px]">
                            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 -mr-16 -mt-16 rounded-full blur-2xl pointer-events-none" />
                            <div className="flex items-center justify-between mb-8 relative z-10 text-primary"><h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-800 flex items-center gap-2"><Activity className="w-4 h-4 text-primary" /> Live Event Stream</h3></div>
                            <div className="flex-1 overflow-y-auto pr-2 custom-scrollbar space-y-4 max-h-[800px] relative z-10">
                                {logs.length > 0 ? logs.map(log => (
                                    <div key={log.id} className="pb-4 border-b border-slate-100 last:border-0 last:pb-0">
                                        <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest">{new Date(log.timestamp).toLocaleTimeString()}</span>
                                        <p className={`text-[10px] font-black uppercase tracking-widest mt-1 ${log.type === 'success' ? 'text-primary' : log.type === 'error' ? 'text-red-500' : log.type === 'warning' ? 'text-amber-500' : 'text-slate-800'}`}>{log.action}</p>
                                        <p className="text-[9px] text-slate-500 font-bold leading-relaxed mt-1 break-words italic uppercase">{log.message}</p>
                                    </div>
                                )) : (<div className="flex flex-col items-center justify-center h-40 text-center text-slate-900"><Activity className="w-6 h-6 text-slate-200 mb-3" /><p className="text-[9px] font-bold text-slate-400 uppercase tracking-widest">Idle Monitoring...</p></div>)}
                            </div>
                        </div>
                    </div>
                </div>
                {selectedDoc && <PreviewModal doc={selectedDoc} onClose={() => setSelectedDoc(null)} />}
                <ModernModal {...modal} onCancel={modal.onCancel || closeModal} />
            </div>
        </div>
    )
}

export default AdminPanel
