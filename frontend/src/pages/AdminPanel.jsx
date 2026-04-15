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
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig'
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

const AdminPanel = () => {
    const navigate = useNavigate()
    const [view, setView] = useState('recent') 
    const [documents, setDocuments] = useState([])
    const [pendingWorks, setPendingWorks] = useState([])
    const [systemStatus, setSystemStatus] = useState({ metrics: {}, health: {} })
    const [searchQuery, setSearchQuery] = useState('')
    const [isSyncing, setIsSyncing] = useState(false)
    const [isProcessingBulk, setIsProcessingBulk] = useState(false)
    const [modal, setModal] = useState({ isOpen: false, type: 'alert', title: '', message: '', confirmText: '', onConfirm: () => {} })
    const [logs, setLogs] = useState([])
    const [selectedCategory, setSelectedCategory] = useState('All')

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
        const matchesCategory = selectedCategory === 'All' || (doc.tags && doc.tags.some(t => t.toLowerCase() === selectedCategory.toLowerCase()))
        const matchesSearch = doc.name.toLowerCase().includes(searchQuery.toLowerCase()) || (doc.client && doc.client.toLowerCase().includes(searchQuery.toLowerCase()))
        return matchesCategory && matchesSearch
    })

    const showModal = (config) => setModal({ ...config, isOpen: true });
    const closeModal = () => setModal(prev => ({ ...prev, isOpen: false }));

    const fetchData = async () => {
        try {
            const [docsRes, statusRes, logRes] = await Promise.all([
                fetch(getApiUrl('/api/documents'), { headers: NGROK_HEADERS }),
                fetch(getApiUrl('/api/admin/system-status'), { headers: NGROK_HEADERS }),
                fetch(getApiUrl('/api/admin/logs'), { headers: NGROK_HEADERS })
            ]);
            
            const docs = await docsRes.json();
            const status = await statusRes.json();
            const logsData = await logRes.json();

            setDocuments(Array.isArray(docs) ? docs : []);
            setSystemStatus(status);
            setLogs(Array.isArray(logsData) ? logsData : []);
            
            if (status.metrics && status.metrics.pendingDocs === 0 && isProcessingBulk) {
                setIsProcessingBulk(false);
            }
        } catch (e) { console.error('Admin Fetch Error:', e); }
    };

    const fetchPendingWorks = async () => {
        try {
            const res = await fetch(getApiUrl('/api/admin/pending-works'), { headers: NGROK_HEADERS });
            const data = await res.json();
            setPendingWorks(Array.isArray(data) ? data : []);
        } catch (e) { console.error('Pending fetch error:', e); }
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 5000);
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        if (view === 'failed' || view === 'process') {
            fetchPendingWorks();
            const interval = setInterval(fetchPendingWorks, 3000);
            return () => clearInterval(interval);
        }
    }, [view]);

    const handleReset = async () => {
        showModal({
            type: 'confirm', title: 'System Wipe Protocol', message: '⚠️ WARNING: All documents and neural data will be purged. Type "DELETE" to confirm.',
            confirmText: 'Initialize Wipe',
            onConfirm: async () => {
                try {
                    const res = await fetch(getApiUrl('/api/admin/reset-database'), { method: 'POST', headers: { ...NGROK_HEADERS, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: 'adminpass', confirm: true }) });
                    if (res.ok) { closeModal(); fetchData(); }
                } catch (e) { console.error(e); }
            }
        });
    };

    const handleBulkProcess = async () => {
        showModal({
            type: 'prompt', title: 'Bulk Ingestion', message: 'Enter server directory path:', placeholder: 'e.g., C:/Data', confirmText: 'Scan',
            onConfirm: async (folderPath) => {
                if (!folderPath) return;
                setIsProcessingBulk(true);
                try {
                    await fetch(getApiUrl('/api/admin/process-folder'), { 
                        method: 'POST', 
                        headers: { ...NGROK_HEADERS, 'Content-Type': 'application/json' }, 
                        body: JSON.stringify({ folderPath }) 
                    });
                    closeModal();
                } catch (e) { setIsProcessingBulk(false); }
            }
        });
    };

    return (
        <div className="animate-page-in pb-12 w-full overflow-x-hidden pt-6">
            <div className="max-w-6xl mx-auto px-6">
                <div className="flex items-center justify-between mb-10">
                    <div>
                        <h1 className="text-3xl font-black text-slate-900 tracking-tighter uppercase italic">Authority Hub</h1>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.4em] mt-1">Vitech Intelligence Protocol</p>
                    </div>
                    <div className="flex gap-4">
                        <button onClick={handleReset} className="px-6 py-2.5 bg-red-50 border border-red-100 text-red-500 hover:bg-red-500 hover:text-white text-[10px] font-black uppercase tracking-widest rounded-xl transition-all shadow-sm">Clear Repository</button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-10">
                    <StatBox label="Database" value={`${systemStatus?.metrics?.totalDocs || 0}`} sub="ASSETS" progress={100} stagger="1" />
                    <StatBox label="Vector Flow" value={`${systemStatus?.metrics?.processedDocs || 0}`} sub="SYNCED" progress={((systemStatus?.metrics?.processedDocs||0)/(systemStatus?.metrics?.totalDocs||1))*100} stagger="2" />
                    <StatBox label="Queue" value={systemStatus?.metrics?.pendingDocs || 0} sub="ACTIVE" progress={systemStatus?.metrics?.pendingDocs > 0 ? 100 : 0} stagger="3" />
                    <StatBox label="Anomalies" value={systemStatus?.metrics?.failedDocs || 0} sub="FAILED" progress={systemStatus?.metrics?.failedDocs > 0 ? 100 : 0} stagger="4" />
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-4 gap-8">
                    <div className="lg:col-span-3">
                        <div className="flex gap-4 mb-6">
                            {[{id:'recent',label:'Registry',icon:ListChecks},{id:'failed',label:'Anomalies',icon:AlertCircle},{id:'process',label:'Pipeline',icon:Activity}].map(tab => (
                                <button key={tab.id} onClick={() => setView(tab.id)} className={`flex items-center gap-2 px-6 py-2.5 text-[10px] font-black uppercase tracking-widest transition-all rounded-full border ${view === tab.id ? 'bg-primary text-white border-primary shadow-lg shadow-primary/20' : 'bg-white border-slate-200 text-slate-500 hover:text-slate-900'}`}>
                                    <tab.icon className="w-3.5 h-3.5" /> {tab.label}
                                </button>
                            ))}
                        </div>
                        
                        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
                            <div className="p-6 border-b border-slate-200 flex justify-between items-center bg-slate-50">
                                <div className="relative group">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                                    <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Filter..." className="bg-white border border-slate-200 py-2.5 pl-9 pr-4 text-[10px] outline-none focus:border-primary/50 w-64 rounded-xl shadow-sm uppercase font-black" />
                                </div>
                                <button onClick={handleBulkProcess} className="px-6 py-2.5 bg-primary text-white text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-primary/90 flex items-center gap-2">{isProcessingBulk ? <Activity className="w-3.5 h-3.5 animate-spin"/> : <HardDrive className="w-3.5 h-3.5"/>} Engine Ingestion</button>
                            </div>
                            
                            <div className="overflow-x-auto">
                                {view === 'recent' ? (
                                    <table className="w-full text-left">
                                        <thead><tr className="bg-slate-50 border-b border-slate-200"><th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Asset</th><th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Commit Date</th></tr></thead>
                                        <tbody>
                                            {filteredDocuments.map(doc => (
                                                <tr key={doc.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors">
                                                    <td className="px-6 py-5">
                                                        <div className="flex items-center gap-3">
                                                            <div className="w-9 h-9 bg-primary/5 text-primary rounded-lg flex items-center justify-center border border-primary/10">
                                                                {React.createElement(getFileIcon(doc.name), { className: "w-4 h-4" })}
                                                            </div>
                                                            <div>
                                                                <p className="text-[10px] font-black text-slate-900 uppercase">{doc.name}</p>
                                                                <p className="text-[8px] text-slate-400 font-bold uppercase">{doc.client} // {doc.project}</p>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td className="px-6 py-5 text-right font-mono text-[9px] text-slate-400 italic font-black">{new Date(doc.createdAt).toLocaleString()}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                ) : (
                                    <div className="p-20 text-center text-slate-300 font-black text-[10px] uppercase tracking-widest">
                                        <Activity className="w-8 h-8 mx-auto mb-4 opacity-20" />
                                        Streaming Logs...
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-1">
                        <div className="bg-white border border-slate-200 rounded-3xl p-6 h-full shadow-sm">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-800 mb-6 flex items-center gap-2 border-b border-slate-100 pb-4"><Activity className="w-4 h-4 text-primary" /> Event Stream</h3>
                            <div className="space-y-4 max-h-[600px] overflow-y-auto pr-2 custom-scrollbar">
                                {logs.map(log => (
                                    <div key={log.id} className="pb-4 border-b border-slate-50 last:border-0">
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="text-[8px] font-bold text-slate-400 uppercase">{new Date(log.timestamp).toLocaleTimeString()}</span>
                                            <span className={`w-1.5 h-1.5 rounded-full ${log.type==='error'?'bg-red-500':log.type==='warning'?'bg-amber-400':'bg-primary'}`} />
                                        </div>
                                        <p className="text-[10px] font-black text-slate-800 uppercase tracking-tighter leading-none mb-1">{log.action}</p>
                                        <p className="text-[8px] text-slate-500 font-bold italic line-clamp-2 uppercase">{log.message}</p>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
                <ModernModal {...modal} onCancel={modal.onCancel || closeModal} />
            </div>
        </div>
    )
}

export default AdminPanel
