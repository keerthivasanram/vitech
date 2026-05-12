import React, { useState, useEffect } from 'react'
import {
    Plus, Search, Trash2,
    Database, HardDrive, FileText,
    Users, ListChecks, AlertCircle, Activity,
    Image, Box, X, ChevronDown, RefreshCw, User, Briefcase, Clock, ShieldAlert
} from 'lucide-react'
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig'
import ModernModal from '../components/ModernModal'
import toast from 'react-hot-toast'

const StatCard = ({ label, value, sub, stagger, onClick, active }) => (
    <button
        onClick={onClick}
        className={`w-full text-left premium-card p-5 stagger-${stagger} animate-page-in opacity-0 fill-mode-forwards transition-colors ${onClick ? 'cursor-pointer hover:border-primary/30' : 'cursor-default'} ${active ? 'border-primary/40 bg-primary/5' : ''}`}
    >
        <p className="text-xs font-medium uppercase tracking-widest text-slate-400 mb-3">{label}</p>
        <p className="text-3xl font-semibold text-slate-900">{value}</p>
        <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
            {sub}
            {onClick && <ChevronDown className={`w-3 h-3 ml-auto transition-transform ${active ? 'rotate-180' : ''}`} />}
        </p>
    </button>
);

const StatusBadge = ({ status }) => {
    const s = String(status || '').toLowerCase();
    if (s === 'failed')
        return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-red-50 text-red-700 border border-red-200">{status}</span>;
    if (s === 'completed' || s === 'success' || s === 'admin' || s === 'indexed' || s === 'employee')
        return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-green-50 text-green-700 border border-green-200">{status}</span>;
    if (s === 'processing')
        return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-amber-50 text-amber-700 border border-amber-200">{status}</span>;
    return <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">{status}</span>;
};

const AdminPanel = () => {
    const [view, setView]                     = useState('recent')
    const [documents, setDocuments]           = useState([])
    const [pendingWorks, setPendingWorks]     = useState([])
    const [systemStatus, setSystemStatus]     = useState({ metrics: {}, health: {} })
    const [searchQuery, setSearchQuery]       = useState('')
    const [isProcessingBulk, setIsProcessingBulk] = useState(false)
    const [modal, setModal]                   = useState({ isOpen: false, type: 'alert', title: '', message: '', confirmText: '', onConfirm: () => {} })
    const [logs, setLogs]                     = useState([])
    const [users, setUsers]                   = useState([])
    const [newUser, setNewUser]               = useState({ username: '', password: '', role: 'employee' })
    const [fileTypeStats, setFileTypeStats]   = useState([])
    const [showFileTypes, setShowFileTypes]   = useState(false)
    const [isSyncing, setIsSyncing]           = useState(false)

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
        'Content-Type': 'application/json'
    };

    const getFileIcon = (name) => {
        const ext = name.split('.').pop().toLowerCase();
        if (['jpg', 'jpeg', 'png'].includes(ext)) return Image;
        if (['dwg', 'dxf', 'sldprt', 'sldasm', 'slddrw', 'prt', 'asm', 'ipt', 'iam', 'catpart', 'catproduct', '3ds', 'sat', 'fbx', 'dae', 'step', 'stp', 'iges', 'igs', 'stl', 'obj'].includes(ext)) return Box;
        if (['xls', 'xlsx', 'csv'].includes(ext)) return Database;
        return FileText;
    };

    const filteredDocuments = documents.filter(doc => {
        const q = searchQuery.toLowerCase();
        return doc.name.toLowerCase().includes(q) || (doc.client && doc.client.toLowerCase().includes(q));
    });

    const filteredPendingWorks = pendingWorks.filter(work => {
        if (view === 'failed' && work.status !== 'failed') return false;
        if (view === 'process' && !['pending', 'processing', 'completed'].includes(work.status)) return false;
        return work.file_name.toLowerCase().includes(searchQuery.toLowerCase());
    });

    const showModal  = (config) => setModal({ ...config, isOpen: true });
    const closeModal = ()       => setModal(prev => ({ ...prev, isOpen: false }));

    const fetchData = async () => {
        try {
            const [docsRes, statusRes, logRes] = await Promise.all([
                fetch(getApiUrl('/api/documents'),           { headers: authHeaders }),
                fetch(getApiUrl('/api/admin/system-status'), { headers: authHeaders }),
                fetch(getApiUrl('/api/admin/logs'),          { headers: authHeaders })
            ]);
            const docs     = await docsRes.json();
            const status   = await statusRes.json();
            const logsData = await logRes.json();
            setDocuments(Array.isArray(docs) ? docs : []);
            setSystemStatus(status);
            setLogs(Array.isArray(logsData) ? logsData : []);
            if (status.metrics?.pendingDocs === 0 && isProcessingBulk) setIsProcessingBulk(false);
        } catch (e) { console.error('Admin Fetch Error:', e); }
    };

    const fetchPendingWorks = async () => {
        try {
            const res  = await fetch(getApiUrl('/api/admin/pending-works'), { headers: authHeaders });
            const data = await res.json();
            setPendingWorks(Array.isArray(data) ? data : []);
        } catch (e) { console.error('Pending fetch error:', e); }
    };

    const fetchFileTypeStats = async () => {
        try {
            const res  = await fetch(getApiUrl('/api/admin/file-type-stats'), { headers: authHeaders });
            const data = await res.json();
            setFileTypeStats(Array.isArray(data) ? data : []);
        } catch (e) { console.error('File type stats error:', e); }
    };

    const handleToggleFileTypes = () => {
        if (!showFileTypes && fileTypeStats.length === 0) fetchFileTypeStats();
        setShowFileTypes(v => !v);
    };

    const fetchUsers = async () => {
        try {
            const res  = await fetch(getApiUrl('/api/auth/users'), { headers: authHeaders });
            const data = await res.json();
            if (data.success) setUsers(data.users);
        } catch (e) { console.error('Users fetch error:', e); }
    };

    const handleCreateUser = async (e) => {
        e.preventDefault();
        const u = { ...newUser, username: newUser.username.trim(), password: newUser.password.trim() };
        if (!u.username || !u.password) { toast.error('Username and password are required'); return; }
        
        const loadToast = toast.loading('Creating employee...');
        try {
            const res  = await fetch(getApiUrl('/api/auth/create-employee'), { 
                method: 'POST', 
                headers: authHeaders, 
                body: JSON.stringify(u) 
            });
            const data = await res.json();
            if (data.success) { 
                toast.success('Employee account created successfully', { id: loadToast });
                setNewUser({ username: '', password: '', role: 'employee' }); 
                fetchUsers(); 
            }
            else {
                toast.error(data.message || 'Creation failed', { id: loadToast });
            }
        } catch (e) { 
            console.error('User creation error:', e); 
            toast.error('Network error during employee creation', { id: loadToast });
        }
    };

    const handleDeleteUser = async (id) => {
        if (!window.confirm('Are you sure you want to delete this employee account?')) return;
        try {
            const res = await fetch(getApiUrl(`/api/auth/users/${id}`), { method: 'DELETE', headers: authHeaders });
            if (res.ok) {
                toast.success('Employee deleted');
                fetchUsers();
            } else {
                toast.error('Failed to delete employee');
            }
        } catch (e) { 
            console.error('User deletion error:', e); 
            toast.error('Network error');
        }
    };

    const handleReset = () => {
        showModal({
            type: 'confirm', title: 'Clear Repository',
            message: 'WARNING: All documents, files, vectors, and logs will be permanently deleted. This cannot be undone.',
            confirmText: 'Clear Everything',
            onConfirm: async () => {
                closeModal();
                try {
                    const res  = await fetch(getApiUrl('/api/admin/reset-database'), { method: 'POST', headers: authHeaders, body: JSON.stringify({ password: 'adminpass' }) });
                    const data = await res.json();
                    if (res.ok && data.success) {
                        await fetchData();
                        showModal({ type: 'success', title: 'Repository Cleared', message: 'All data has been purged.', confirmText: 'Done', showCancel: false, onConfirm: closeModal });
                    } else {
                        showModal({ type: 'error', title: 'Reset Failed', message: data.error || 'Unexpected error.', confirmText: 'Close', showCancel: false, onConfirm: closeModal });
                    }
                } catch (e) {
                    showModal({ type: 'error', title: 'Network Error', message: 'Could not reach the server.', confirmText: 'Close', showCancel: false, onConfirm: closeModal });
                }
            }
        });
    };

    const handleDbSync = () => {
        showModal({
            type: 'confirm',
            title: 'DB Sync',
            message: 'This will scan all database records and remove entries whose files no longer exist on disk. Continue?',
            confirmText: 'Sync Now',
            onConfirm: async () => {
                closeModal();
                setIsSyncing(true);
                try {
                    const res  = await fetch(getApiUrl('/api/admin/db-sync'), { method: 'POST', headers: authHeaders });
                    const data = await res.json();
                    if (data.success) {
                        toast.success(`DB Sync complete — ${data.total} ghost record${data.total !== 1 ? 's' : ''} removed`);
                        fetchData();
                    } else {
                        toast.error('DB Sync failed');
                    }
                } catch {
                    toast.error('Network error during DB Sync');
                } finally {
                    setIsSyncing(false);
                }
            }
        });
    };

    const handleBulkProcess = () => {
        showModal({
            type: 'prompt', title: 'Bulk Ingestion', message: 'Enter server directory path:', placeholder: 'e.g., C:/Data', confirmText: 'Scan',
            onConfirm: async (folderPath) => {
                if (!folderPath) return;
                setIsProcessingBulk(true);
                try {
                    await fetch(getApiUrl('/api/admin/process-folder'), { method: 'POST', headers: authHeaders, body: JSON.stringify({ folderPath }) });
                    closeModal();
                } catch { setIsProcessingBulk(false); }
            }
        });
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
        if (view === 'users') fetchUsers();
    }, [view]);

    const TABS = [
        { id: 'recent',  label: 'Registry',   icon: ListChecks },
        { id: 'failed',  label: 'Anomalies',  icon: AlertCircle },
        { id: 'process', label: 'Pipeline',   icon: Activity },
        { id: 'users',   label: 'Employees',  icon: Users },
    ];

    const inputCls = 'w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all';
    const thCls   = 'px-4 py-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400 text-left bg-slate-50';
    const tdCls   = 'px-4 py-3';

    return (
        <div className="max-w-6xl mx-auto space-y-6 animate-page-in">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900">Admin Panel</h1>
                    <p className="text-sm text-slate-500 mt-0.5">System management and monitoring</p>
                </div>
                <div className="flex gap-3">
                    <button
                        onClick={handleDbSync}
                        disabled={isSyncing}
                        className="flex items-center gap-2 px-4 py-2 bg-slate-50 border border-slate-200 text-slate-600 hover:text-slate-900 text-sm font-medium rounded-lg transition-colors disabled:opacity-50"
                    >
                        <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                        DB Sync
                    </button>
                    <button
                        onClick={handleBulkProcess}
                        className="flex items-center gap-2 px-4 py-2 bg-slate-50 border border-slate-200 text-slate-600 hover:text-slate-900 text-sm font-medium rounded-lg transition-colors"
                    >
                        {isProcessingBulk ? <Activity className="w-4 h-4 animate-spin" /> : <HardDrive className="w-4 h-4" />}
                        Bulk Ingest
                    </button>
                    <button
                        onClick={handleReset}
                        className="flex items-center gap-2 px-4 py-2 bg-red-50 border border-red-200 text-red-600 hover:bg-red-100 text-sm font-medium rounded-lg transition-colors"
                    >
                        <X className="w-4 h-4" /> Clear Repo
                    </button>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                    label="Total Assets" value={systemStatus?.metrics?.totalDocs || 0}
                    sub="click for breakdown" stagger="1"
                    onClick={handleToggleFileTypes} active={showFileTypes}
                />
                <StatCard label="Processed" value={systemStatus?.metrics?.processedDocs || 0} sub="vectors synced"     stagger="2" />
                <StatCard label="Queue"     value={systemStatus?.metrics?.pendingDocs   || 0} sub="pending jobs"       stagger="3" />
                <StatCard label="Failed"    value={systemStatus?.metrics?.failedDocs    || 0} sub="requires attention" stagger="4" />
            </div>

            {/* File type breakdown panel */}
            {showFileTypes && (
                <div className="premium-card p-5 animate-page-in">
                    <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-4">Files by Type</p>
                    {fileTypeStats.length === 0 ? (
                        <p className="text-sm text-slate-400">No data yet</p>
                    ) : (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            {fileTypeStats.map(({ ext, count }) => {
                                const total = fileTypeStats.reduce((s, x) => s + x.count, 0);
                                const pct   = total > 0 ? Math.round((count / total) * 100) : 0;
                                return (
                                    <div key={ext} className="flex flex-col gap-1.5">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-600">{ext}</span>
                                            <span className="text-xs font-semibold text-slate-800">{count}</span>
                                        </div>
                                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                            <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                                        </div>
                                        <span className="text-[10px] text-slate-400">{pct}%</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                {/* Main panel */}
                <div className="lg:col-span-3 space-y-4">
                    {/* Tab bar + search */}
                    <div className="flex items-center justify-between gap-4 flex-wrap">
                        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg shadow-sm">
                            {TABS.map(tab => (
                                <button
                                    key={tab.id}
                                    onClick={() => setView(tab.id)}
                                    className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                                        view === tab.id
                                            ? 'bg-primary/10 text-primary'
                                            : 'text-slate-500 hover:text-slate-900'
                                    }`}
                                >
                                    <tab.icon className="w-3.5 h-3.5" />{tab.label}
                                </button>
                            ))}
                        </div>
                        <div className="flex items-center gap-2">
                            {view === 'failed' && filteredPendingWorks.length > 0 && (
                                <button
                                    onClick={async () => {
                                        await fetch(getApiUrl('/api/admin/clear-errors'), { method: 'POST', headers: authHeaders });
                                        fetchPendingWorks();
                                    }}
                                    className="flex items-center gap-1.5 px-3 py-2 text-xs text-red-500 border border-red-200 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
                                >
                                    <Trash2 className="w-3.5 h-3.5" /> Clear errors
                                </button>
                            )}
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    placeholder="Filter…"
                                    className="bg-white border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 w-48 transition-all shadow-sm"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Table */}
                    <div className="premium-card overflow-hidden">
                        {view === 'users' ? (
                            <div>
                                {/* Add user form */}
                                <div className="p-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-4 gap-3">
                                    <input type="text" placeholder="Username" value={newUser.username} onChange={e => setNewUser({ ...newUser, username: e.target.value })} className={inputCls} />
                                    <input type="password" placeholder="Password" value={newUser.password} onChange={e => setNewUser({ ...newUser, password: e.target.value })} className={inputCls} />
                                    <select value={newUser.role} onChange={e => setNewUser({ ...newUser, role: e.target.value })} className={inputCls + ' cursor-pointer'}>
                                        <option value="employee">Employee</option>
                                        <option value="admin">Admin</option>
                                    </select>
                                    <button onClick={handleCreateUser} className="flex items-center justify-center gap-2 bg-primary hover:bg-primary-hover text-white text-sm font-medium rounded-lg py-2 transition-colors">
                                        <Plus className="w-4 h-4" /> Create
                                    </button>
                                </div>
                                <table className="w-full">
                                    <thead className="border-b border-slate-100">
                                        <tr><th className={thCls}>Operator</th><th className={thCls}>Role</th><th className={thCls + ' text-right'}>Actions</th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {users.map(u => (
                                            <tr key={u._id} className="hover:bg-slate-50 transition-colors">
                                                <td className={tdCls + ' text-sm text-slate-700'}>{u.username}</td>
                                                <td className={tdCls}><StatusBadge status={u.role} /></td>
                                                <td className={tdCls + ' text-right'}>
                                                    <button onClick={() => handleDeleteUser(u._id)} className="p-1.5 text-slate-400 hover:text-red-500 transition-colors"><Trash2 className="w-4 h-4" /></button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : view === 'recent' ? (
                            <table className="w-full">
                                <thead className="border-b border-slate-100">
                                    <tr><th className={thCls}>Asset</th><th className={thCls + ' text-right hidden md:table-cell'}>Ingested</th></tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredDocuments.map(doc => {
                                        const Icon = getFileIcon(doc.name);
                                        return (
                                            <tr key={doc.id} className="hover:bg-slate-50 transition-colors">
                                                <td className={tdCls}>
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 bg-primary/10 border border-primary/20 text-primary rounded-lg flex items-center justify-center shrink-0">
                                                            <Icon className="w-4 h-4" />
                                                        </div>
                                                        <div>
                                                            <p className="text-sm text-slate-700 truncate max-w-xs">{doc.name}</p>
                                                            <p className="text-xs text-slate-400">{doc.client} / {doc.project}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className={tdCls + ' text-xs text-slate-400 text-right hidden md:table-cell font-mono'}>
                                                    {new Date(doc.createdAt).toLocaleString()}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {filteredDocuments.length === 0 && (
                                        <tr><td colSpan="2" className="px-4 py-16 text-center text-sm text-slate-400">No documents found</td></tr>
                                    )}
                                </tbody>
                            </table>
                        ) : view === 'failed' ? (
                            /* ── Anomalies: rich error cards ── */
                            <div className="divide-y divide-slate-100">
                                {filteredPendingWorks.length === 0 && (
                                    <div className="flex flex-col items-center justify-center py-16 text-center">
                                        <ShieldAlert className="w-8 h-8 text-slate-200 mb-2" />
                                        <p className="text-sm text-slate-400">No anomalies detected</p>
                                    </div>
                                )}
                                {filteredPendingWorks.map(work => (
                                    <div key={work.id} className="px-4 py-3 hover:bg-red-50/30 transition-colors">
                                        <div className="flex items-start gap-3">
                                            <div className="mt-0.5 w-7 h-7 rounded-lg bg-red-50 border border-red-100 flex items-center justify-center shrink-0">
                                                <AlertCircle className="w-3.5 h-3.5 text-red-500" />
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="text-sm font-medium text-slate-800 truncate">{work.file_name}</p>
                                                {work.error_message && (
                                                    <p className="text-xs text-red-600 mt-0.5 leading-snug line-clamp-2">{work.error_message}</p>
                                                )}
                                                <div className="flex flex-wrap items-center gap-3 mt-1.5">
                                                    {work.phase && (
                                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 font-mono">{work.phase}</span>
                                                    )}
                                                    {work.client && (
                                                        <span className="flex items-center gap-1 text-[10px] text-slate-400">
                                                            <User className="w-2.5 h-2.5" />{work.client}
                                                        </span>
                                                    )}
                                                    {work.project && (
                                                        <span className="flex items-center gap-1 text-[10px] text-slate-400">
                                                            <Briefcase className="w-2.5 h-2.5" />{work.project}
                                                        </span>
                                                    )}
                                                    {work.updated_at && (
                                                        <span className="flex items-center gap-1 text-[10px] text-slate-300">
                                                            <Clock className="w-2.5 h-2.5" />
                                                            {new Date(work.updated_at).toLocaleString()}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            /* ── Pipeline: table view ── */
                            <table className="w-full">
                                <thead className="border-b border-slate-100">
                                    <tr>
                                        <th className={thCls}>File</th>
                                        <th className={thCls}>Status</th>
                                        <th className={thCls + ' hidden sm:table-cell'}>Phase</th>
                                        <th className={thCls + ' text-right'}>Progress</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredPendingWorks.length === 0 && (
                                        <tr><td colSpan="4" className="px-4 py-16 text-center text-sm text-slate-400">No pipeline items</td></tr>
                                    )}
                                    {filteredPendingWorks.map(work => (
                                        <tr key={work.id} className="hover:bg-slate-50 transition-colors">
                                            <td className={tdCls}>
                                                <p className="text-sm text-slate-700 truncate max-w-[200px]">{work.file_name}</p>
                                                {work.error_message && <p className="text-xs text-red-500 mt-0.5 truncate max-w-[200px]">{work.error_message}</p>}
                                            </td>
                                            <td className={tdCls}><StatusBadge status={work.status} /></td>
                                            <td className={tdCls + ' text-xs text-slate-400 hidden sm:table-cell'}>{work.phase || '—'}</td>
                                            <td className={tdCls + ' text-right text-sm font-mono text-slate-500'}>{work.progress}%</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>

                {/* Event stream */}
                <div className="lg:col-span-1">
                    <div className="premium-card p-4 h-full">
                        <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                            <Activity className="w-4 h-4 text-primary" />
                            <h3 className="text-sm font-medium text-slate-900">Event Stream</h3>
                        </div>
                        <div className="space-y-3 max-h-[520px] overflow-y-auto custom-scrollbar pr-1">
                            {logs.map(log => (
                                <div key={log.id} className="pb-3 border-b border-slate-100 last:border-0">
                                    <div className="flex items-center justify-between mb-1">
                                        <span className="text-[10px] text-slate-400 font-mono">{new Date(log.timestamp).toLocaleTimeString()}</span>
                                        <span className={`w-1.5 h-1.5 rounded-full ${log.type === 'error' ? 'bg-red-400' : log.type === 'warning' ? 'bg-amber-400' : 'bg-primary'}`} />
                                    </div>
                                    <p className="text-xs font-medium text-slate-700 leading-snug">{log.action}</p>
                                    <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-2">{log.message}</p>
                                </div>
                            ))}
                            {logs.length === 0 && <p className="text-xs text-slate-400 text-center py-8">No events yet</p>}
                        </div>
                    </div>
                </div>
            </div>

            <ModernModal {...modal} onCancel={modal.onCancel || closeModal} />
        </div>
    );
};

export default AdminPanel;
