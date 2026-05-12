import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig'
import toast from 'react-hot-toast'
import {
    Search, Building2, ArrowLeft,
    FileText, Clock, Eye, ChevronRight, Cog,
    ChevronDown, Calendar, Layers, Plus, Trash2,
    MoreHorizontal, X, FolderOpen, Pencil, CheckSquare
} from 'lucide-react'

const MS_OFFICE_EXTS = new Set(['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'csv']);
const CAD_EXTS       = new Set(['dwg', 'dxf', 'sldprt', 'sldasm', 'slddrw', 'prt', 'asm', 'ipt', 'iam', 'catpart', 'catproduct', '3ds', 'sat', 'fbx', 'dae', 'step', 'stp', 'iges', 'igs', 'stl', 'obj']);

const EXT_LABEL = {
    pdf: 'PDF', docx: 'Word', doc: 'Word', xlsx: 'Excel', xls: 'Excel',
    pptx: 'PowerPoint', ppt: 'PowerPoint', txt: 'Text', csv: 'CSV',
    dwg: 'CAD', dxf: 'CAD', step: 'CAD', stp: 'CAD', iges: 'CAD', igs: 'CAD',
    stl: '3D', obj: '3D', jpg: 'Image', jpeg: 'Image', png: 'Image'
};
const EXT_COLOR = {
    pdf:  'text-red-600 bg-red-50 border-red-200',
    docx: 'text-blue-600 bg-blue-50 border-blue-200',
    doc:  'text-blue-600 bg-blue-50 border-blue-200',
    xlsx: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    xls:  'text-emerald-600 bg-emerald-50 border-emerald-200',
    pptx: 'text-orange-600 bg-orange-50 border-orange-200',
    ppt:  'text-orange-600 bg-orange-50 border-orange-200',
    csv:  'text-teal-600 bg-teal-50 border-teal-200',
    txt:  'text-slate-600 bg-slate-50 border-slate-200',
    dwg:  'text-violet-600 bg-violet-50 border-violet-200',
    dxf:  'text-violet-600 bg-violet-50 border-violet-200',
    step: 'text-violet-600 bg-violet-50 border-violet-200',
    stp:  'text-violet-600 bg-violet-50 border-violet-200',
};
const extColor = ext => EXT_COLOR[ext] || 'text-slate-500 bg-slate-50 border-slate-200';
const extLabel = ext => EXT_LABEL[ext] || ext.toUpperCase();

const InlineModal = ({ title, onClose, children }) => (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50" onClick={onClose}>
        <div className="bg-white rounded-xl shadow-xl p-6 w-full max-w-sm mx-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
                <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors">
                    <X className="w-4 h-4" />
                </button>
            </div>
            {children}
        </div>
    </div>
);

const FileActionMenu = ({ doc, onPreview, onDeleteFile, clients, allProjects, onMoveClientConfirm, onMoveProjectConfirm, onFetchProjects, actionLoading }) => {
    const [open, setOpen] = useState(false);
    const [subMenu, setSubMenu] = useState(null); // null | 'client' | 'project'
    const [moveValue, setMoveValue] = useState('');
    const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
    const btnRef = useRef(null);
    const closeAll = () => { setOpen(false); setSubMenu(null); setMoveValue(''); };
    const handleOpen = () => {
        if (btnRef.current) {
            const rect = btnRef.current.getBoundingClientRect();
            setMenuPos({ top: rect.bottom + 4, right: window.innerWidth - rect.right });
        }
        setOpen(true); setSubMenu(null); setMoveValue('');
    };
    return (
        <div className="flex items-center gap-1 shrink-0">
            <button onClick={onPreview} className="p-2 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors">
                <Eye className="w-4 h-4" />
            </button>
            <div>
                <button ref={btnRef} onClick={open ? closeAll : handleOpen} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
                    <MoreHorizontal className="w-4 h-4" />
                </button>
                {open && createPortal(<div className="fixed inset-0 z-[9998]" onClick={closeAll} />, document.body)}
                {open && !subMenu && createPortal(
                    <div style={{ position: 'fixed', top: menuPos.top, right: menuPos.right, zIndex: 9999 }} className="bg-white border border-slate-200 rounded-lg shadow-lg py-1 min-w-[168px]">
                        <button onClick={() => setSubMenu('client')}
                            className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                            <Building2 className="w-3.5 h-3.5 text-slate-400" /> Move to Client
                        </button>
                        <button onClick={() => { setSubMenu('project'); onFetchProjects?.(); }}
                            className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2">
                            <FolderOpen className="w-3.5 h-3.5 text-slate-400" /> Move to Project
                        </button>
                        <div className="my-1 border-t border-slate-100" />
                        <button onClick={() => { closeAll(); onDeleteFile(); }}
                            className="w-full text-left px-3 py-2 text-xs text-red-600 hover:bg-red-50 flex items-center gap-2">
                            <Trash2 className="w-3.5 h-3.5" /> Delete File
                        </button>
                    </div>,
                    document.body
                )}
                {open && subMenu && createPortal(
                    <div style={{ position: 'fixed', top: menuPos.top, right: menuPos.right, zIndex: 9999 }} className="bg-white border border-slate-200 rounded-xl shadow-xl w-56 p-3">
                        <div className="flex items-center gap-2 mb-2">
                            <button onClick={() => { setSubMenu(null); setMoveValue(''); }}
                                className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors">
                                <ArrowLeft className="w-3.5 h-3.5" />
                            </button>
                            <span className="text-xs font-semibold text-slate-800">
                                {subMenu === 'client' ? 'Move to Client' : 'Move to Project'}
                            </span>
                        </div>
                        <p className="text-[10px] text-slate-400 truncate mb-2">{doc.name}</p>
                        <select value={moveValue} onChange={e => setMoveValue(e.target.value)}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900 mb-3 focus:outline-none focus:ring-2 focus:ring-primary/20">
                            <option value="">Select {subMenu}…</option>
                            {subMenu === 'client'
                                ? (clients || []).map(c => <option key={c.name} value={c.name}>{c.name}</option>)
                                : (allProjects || []).map(p => <option key={p.name} value={p.name}>{p.name}</option>)
                            }
                        </select>
                        <div className="flex gap-2">
                            <button onClick={closeAll}
                                className="flex-1 px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg transition-colors">
                                Cancel
                            </button>
                            <button
                                disabled={!moveValue || actionLoading}
                                onClick={async () => {
                                    if (subMenu === 'client') await onMoveClientConfirm?.(doc, moveValue);
                                    else await onMoveProjectConfirm?.(doc, moveValue);
                                    closeAll();
                                }}
                                className="flex-1 px-3 py-1.5 text-xs bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50"
                            >
                                {actionLoading ? 'Moving…' : 'Move'}
                            </button>
                        </div>
                    </div>,
                    document.body
                )}
            </div>
        </div>
    );
};

const YearGroup = ({ year, fileTypes, onPreview, onDeleteFile, clients, allProjects, onMoveClientConfirm, onMoveProjectConfirm, onFetchProjects, actionLoading, selectMode, selectedIds, onToggleSelect }) => {
    const [open, setOpen] = useState(true);
    const totalFiles = Object.values(fileTypes).reduce((s, arr) => s + arr.length, 0);
    return (
        <div className="premium-card overflow-hidden">
            <button
                onClick={() => setOpen(o => !o)}
                className="w-full flex items-center justify-between px-5 py-4 hover:bg-slate-50 transition-colors"
            >
                <div className="flex items-center gap-3">
                    <Calendar className="w-4 h-4 text-primary" />
                    <span className="text-sm font-semibold text-slate-800">{year}</span>
                    <span className="text-xs text-slate-400">{totalFiles} file{totalFiles !== 1 ? 's' : ''}</span>
                </div>
                <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? '' : '-rotate-90'}`} />
            </button>
            {open && (
                <div className="border-t border-slate-100 divide-y divide-slate-100">
                    {Object.entries(fileTypes).map(([ext, files]) => (
                        <div key={ext}>
                            <div className="flex items-center gap-2 px-5 py-2 bg-slate-50/60">
                                <span className={`text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded border ${extColor(ext)}`}>
                                    {extLabel(ext)}
                                </span>
                                <span className="text-xs text-slate-400">{files.length} file{files.length !== 1 ? 's' : ''}</span>
                            </div>
                            {files.map(doc => (
                                <div key={doc.id} className="flex items-center justify-between px-5 py-3 hover:bg-slate-50 transition-colors group">
                                    {selectMode && (
                                        <input type="checkbox" checked={selectedIds?.has(doc.id)} onChange={() => onToggleSelect?.(doc.id)}
                                            className="w-4 h-4 accent-primary shrink-0 cursor-pointer mr-2" />
                                    )}
                                    <div className="flex items-center gap-3 min-w-0">
                                        <FileText className="w-4 h-4 text-slate-300 shrink-0" />
                                        <div className="min-w-0">
                                            <p className="text-sm text-slate-700 group-hover:text-slate-900 transition-colors truncate">{doc.name}</p>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <Clock className="w-3 h-3 text-slate-400" />
                                                <span className="text-xs text-slate-400">{doc.date || '—'}</span>
                                                {doc.project && <><span className="text-slate-300">·</span><span className="text-xs text-slate-400">{doc.project}</span></>}
                                                {doc.size && <><span className="text-slate-300">·</span><span className="text-xs text-slate-400">{doc.size}</span></>}
                                            </div>
                                        </div>
                                    </div>
                                    <FileActionMenu
                                        doc={doc}
                                        onPreview={() => onPreview(doc)}
                                        onDeleteFile={() => onDeleteFile(doc)}
                                        clients={clients}
                                        allProjects={allProjects}
                                        onMoveClientConfirm={onMoveClientConfirm}
                                        onMoveProjectConfirm={onMoveProjectConfirm}
                                        onFetchProjects={onFetchProjects}
                                        actionLoading={actionLoading}
                                    />
                                </div>
                            ))}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const PortalFileRow = ({ doc, onPreview, onDeleteFile, clients, allProjects, onMoveClientConfirm, onMoveProjectConfirm, onFetchProjects, actionLoading, selectMode, isSelected, onToggleSelect }) => (
    <div className="flex items-center justify-between px-4 py-3 hover:bg-slate-50 transition-colors group">
        {selectMode && (
            <input type="checkbox" checked={isSelected} onChange={() => onToggleSelect(doc.id)}
                className="w-4 h-4 accent-primary shrink-0 cursor-pointer mr-1" />
        )}
        <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-slate-400" />
            </div>
            <div className="min-w-0">
                <p className="text-sm text-slate-700 group-hover:text-slate-900 transition-colors truncate">{doc.name}</p>
                <div className="flex items-center gap-2 mt-0.5">
                    <Clock className="w-3 h-3 text-slate-400" />
                    <span className="text-xs text-slate-400">{doc.date}</span>
                    {doc.project && <><span className="text-slate-300">·</span><span className="text-xs text-slate-400">{doc.project}</span></>}
                    {doc.size && <><span className="text-slate-300">·</span><span className="text-xs text-slate-400">{doc.size}</span></>}
                </div>
            </div>
        </div>
        <FileActionMenu
            doc={doc}
            onPreview={onPreview}
            onDeleteFile={onDeleteFile}
            clients={clients}
            allProjects={allProjects}
            onMoveClientConfirm={onMoveClientConfirm}
            onMoveProjectConfirm={onMoveProjectConfirm}
            onFetchProjects={onFetchProjects}
            actionLoading={actionLoading}
        />
    </div>
);

const ClientCard = ({ name, docs, lastActivity, onClick }) => (
    <button
        onClick={onClick}
        className="w-full text-left premium-card p-5 hover:border-primary/30 transition-all group"
    >
        <div className="flex items-start justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <Building2 className="w-5 h-5" />
            </div>
            <span className="text-lg font-semibold text-slate-900">{docs}</span>
        </div>
        <h3 className="text-sm font-medium text-slate-800 group-hover:text-primary transition-colors mb-1 truncate">{name}</h3>
        <div className="flex items-center justify-between pt-3 border-t border-slate-100 mt-4">
            <span className="text-[11px] text-slate-400 flex items-center gap-1.5">
                <Clock className="w-3 h-3" />
                {lastActivity ? new Date(lastActivity).toLocaleDateString() : 'No activity'}
            </span>
            <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
        </div>
    </button>
);

const ClientsPage = () => {
    const navigate = useNavigate()
    const [clients,        setClients]        = useState([])
    const [isLoading,      setIsLoading]      = useState(true)
    const [searchTerm,     setSearchTerm]     = useState('')
    const [selectedClient, setSelectedClient] = useState(null)
    const [clientDocs,     setClientDocs]     = useState([])
    const [fileTypeFilter, setFileTypeFilter] = useState('All')
    const [subSearch,      setSubSearch]      = useState('')
    const [viewMode,       setViewMode]       = useState('list')
    const [groupedFiles,   setGroupedFiles]   = useState(null)
    const [groupedLoading, setGroupedLoading] = useState(false)

    // Modal / action state
    const [modal,          setModal]          = useState(null)  // 'add' | 'move-client' | 'move-project' | 'delete-file' | 'delete-client'
    const [addName,        setAddName]        = useState('')
    const [actionFile,     setActionFile]     = useState(null)
    const [moveTarget,     setMoveTarget]     = useState('')
    const [allProjects,    setAllProjects]    = useState([])
    const [actionLoading,  setActionLoading]  = useState(false)

    // Rename state
    const [editingName,    setEditingName]    = useState(false)
    const [nameInput,      setNameInput]      = useState('')

    // Multi-select state
    const [selectMode,     setSelectMode]     = useState(false)
    const [selectedIds,    setSelectedIds]    = useState(new Set())
    const [bulkMoveTarget, setBulkMoveTarget] = useState('')
    const [bulkMoveDest,   setBulkMoveDest]   = useState('')
    const [bulkMoving,     setBulkMoving]     = useState(false)

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
        'Content-Type': 'application/json'
    };

    useEffect(() => { fetchClients(); }, []);
    useEffect(() => {
        if (selectedClient) {
            setViewMode('list');
            setGroupedFiles(null);
            setFileTypeFilter('All');
            fetchClientDocuments(selectedClient.name);
        }
    }, [selectedClient]);
    useEffect(() => {
        if (selectedClient && viewMode === 'grouped' && !groupedFiles) {
            fetchGroupedFiles(selectedClient.name);
        }
    }, [viewMode]);

    const fetchClients = async () => {
        try {
            const res  = await fetch(getApiUrl('/api/clients'), { headers: authHeaders });
            const data = await res.json();
            setClients(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error('Failed to load clients:', err);
        } finally {
            setIsLoading(false);
        }
    };

    const fetchClientDocuments = async (name) => {
        try {
            const res  = await fetch(getApiUrl(`/api/clients/${encodeURIComponent(name)}/documents`), { headers: authHeaders });
            const data = await res.json();
            setClientDocs(Array.isArray(data) ? data : []);
        } catch (err) { console.error('Failed to load client docs:', err); }
    };

    const fetchGroupedFiles = async (name) => {
        setGroupedLoading(true);
        try {
            const res  = await fetch(getApiUrl(`/api/clients/${encodeURIComponent(name)}/files`), { headers: authHeaders });
            const data = await res.json();
            setGroupedFiles(data && typeof data === 'object' ? data : {});
        } catch { setGroupedFiles({}); }
        finally { setGroupedLoading(false); }
    };

    const fetchAllProjects = async () => {
        if (allProjects.length > 0) return;
        try {
            const res  = await fetch(getApiUrl('/api/projects'), { headers: authHeaders });
            const data = await res.json();
            setAllProjects(Array.isArray(data) ? data : []);
        } catch {}
    };

    // ── Actions ──────────────────────────────────────────────────────────────────

    const closeModal = () => { setModal(null); setActionFile(null); setMoveTarget(''); setAddName(''); };

    const handleAddClient = async () => {
        if (!addName.trim()) return;
        setActionLoading(true);
        try {
            const res = await fetch(getApiUrl('/api/clients'), { method: 'POST', headers: authHeaders, body: JSON.stringify({ name: addName.trim() }) });
            if (res.ok) { toast.success(`Client "${addName.trim()}" created`); closeModal(); fetchClients(); }
            else toast.error('Failed to create client');
        } catch { toast.error('Network error'); }
        finally { setActionLoading(false); }
    };

    const handleDeleteClient = async () => {
        if (!selectedClient) return;
        setActionLoading(true);
        try {
            const res  = await fetch(getApiUrl(`/api/clients/${encodeURIComponent(selectedClient.name)}`), { method: 'DELETE', headers: authHeaders });
            const data = await res.json();
            if (data.success) {
                toast.success(`Client deleted — ${data.deletedFiles} file(s) removed`);
                closeModal();
                setSelectedClient(null);
                setGroupedFiles(null);
                fetchClients();
            } else toast.error('Failed to delete client');
        } catch { toast.error('Network error'); }
        finally { setActionLoading(false); }
    };

    const handleMoveFile = async () => {
        if (!actionFile || !moveTarget) return;
        setActionLoading(true);
        const body = modal === 'move-client' ? { client: moveTarget } : { project: moveTarget };
        try {
            const res = await fetch(getApiUrl(`/api/files/${encodeURIComponent(actionFile.id)}/move`), { method: 'PUT', headers: authHeaders, body: JSON.stringify(body) });
            if (res.ok) {
                toast.success(`Moved to "${moveTarget}"`);
                closeModal();
                fetchClientDocuments(selectedClient.name);
                setGroupedFiles(null);
            } else toast.error('Move failed');
        } catch { toast.error('Network error'); }
        finally { setActionLoading(false); }
    };

    const handleMoveFileDirect = async (doc, body) => {
        setActionLoading(true);
        try {
            const res = await fetch(getApiUrl(`/api/files/${encodeURIComponent(doc.id)}/move`), { method: 'PUT', headers: authHeaders, body: JSON.stringify(body) });
            if (res.ok) {
                toast.success(`Moved to "${Object.values(body)[0]}"`);
                fetchClientDocuments(selectedClient.name);
                setGroupedFiles(null);
            } else toast.error('Move failed');
        } catch { toast.error('Network error'); }
        finally { setActionLoading(false); }
    };

    const handleDeleteFile = async () => {
        if (!actionFile) return;
        setActionLoading(true);
        try {
            const res = await fetch(getApiUrl(`/api/files/${encodeURIComponent(actionFile.id)}`), { method: 'DELETE', headers: authHeaders });
            if (res.ok) {
                toast.success('File deleted');
                closeModal();
                fetchClientDocuments(selectedClient.name);
                setGroupedFiles(null);
                fetchClients();
            } else toast.error('Delete failed');
        } catch { toast.error('Network error'); }
        finally { setActionLoading(false); }
    };

    const handleRename = async () => {
        const trimmed = nameInput.trim();
        if (!trimmed || trimmed === selectedClient.name) { setEditingName(false); return; }
        try {
            const res  = await fetch(getApiUrl(`/api/clients/${encodeURIComponent(selectedClient.name)}/rename`), {
                method: 'PUT', headers: { ...authHeaders, 'Content-Type': 'application/json' },
                body: JSON.stringify({ newName: trimmed })
            });
            const data = await res.json();
            if (data.success) {
                setSelectedClient(c => ({ ...c, name: data.name }));
                fetchClients();
                toast.success('Client renamed');
            }
        } catch { toast.error('Rename failed'); }
        setEditingName(false);
    };

    const toggleSelect = id => setSelectedIds(prev => {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        return next;
    });

    const handleBulkMove = async () => {
        if (!bulkMoveDest || selectedIds.size === 0) return;
        setBulkMoving(true);
        const payload = bulkMoveTarget === 'client' ? { client: bulkMoveDest } : { project: bulkMoveDest };
        try {
            await Promise.all([...selectedIds].map(id =>
                fetch(getApiUrl(`/api/files/${encodeURIComponent(id)}/move`), {
                    method: 'PUT', headers: { ...authHeaders, 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                })
            ));
            toast.success(`${selectedIds.size} file${selectedIds.size > 1 ? 's' : ''} moved`);
            setSelectedIds(new Set()); setSelectMode(false); setBulkMoveDest(''); setBulkMoveTarget('');
            fetchClientDocuments(selectedClient.name);
            setGroupedFiles(null);
        } catch { toast.error('Bulk move failed'); }
        setBulkMoving(false);
    };

    // ── File action helpers ───────────────────────────────────────────────────────

    const openMoveClient  = (doc) => { setActionFile(doc); setModal('move-client'); };
    const openMoveProject = (doc) => { setActionFile(doc); setModal('move-project'); fetchAllProjects(); };
    const openDeleteFile  = (doc) => { setActionFile(doc); setModal('delete-file'); };

    const openLocalFile = async (filePath) => {
        try {
            const res = await fetch(getApiUrl('/api/upload/open-local'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...NGROK_HEADERS, 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` },
                body: JSON.stringify({ filePath })
            });
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                const data = await res.json();
                if (!data.success) console.error('Failed to open local file:', data.error);
            } else {
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filePath.split(/[\\/]/).pop();
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 5000);
            }
        } catch (err) { console.error('Error opening local file:', err); }
    };

    const previewFile = (doc) => {
        const ext = (doc.name || '').split('.').pop().toLowerCase();
        if (CAD_EXTS.has(ext))       navigate(`/cad-preview/${doc.id}`);
        else if (MS_OFFICE_EXTS.has(ext)) openLocalFile(doc.path);
        else window.open(getApiUrl(`/api/upload/preview?path=${encodeURIComponent(doc.path)}&token=${localStorage.getItem('auth_token') || ''}`), '_blank');
    };

    const filteredClients = clients.filter(c => {
        const kws = searchTerm.toLowerCase().split(' ').filter(Boolean);
        return kws.length === 0 || kws.every(kw => c.name.toLowerCase().includes(kw));
    });

    // ── Client detail view ────────────────────────────────────────────────────────
    if (selectedClient) {
        const availableTypes = ['All', ...Array.from(new Set(
            clientDocs.map(d => ((d.name || '').split('.').pop() || '').toUpperCase()).filter(Boolean)
        )).sort()];

        const visibleDocs = clientDocs.filter(d => {
            const ext = ((d.name || '').split('.').pop() || '').toUpperCase();
            return (fileTypeFilter === 'All' || ext === fileTypeFilter) &&
                   subSearch.trim().split(' ').filter(Boolean).every(kw => (d.name || '').toLowerCase().includes(kw));
        });

        return (
            <div className="max-w-4xl mx-auto space-y-6 animate-page-in">
                <div className="flex items-center gap-4">
                    <button
                        onClick={() => { setSelectedClient(null); setGroupedFiles(null); setSelectMode(false); setSelectedIds(new Set()); setEditingName(false); }}
                        className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:border-slate-300 transition-all"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="flex-1 min-w-0">
                        {editingName ? (
                            <input
                                autoFocus
                                value={nameInput}
                                onChange={e => setNameInput(e.target.value)}
                                onBlur={handleRename}
                                onKeyDown={e => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') setEditingName(false); }}
                                className="text-xl font-semibold text-slate-900 bg-transparent border-b-2 border-primary outline-none w-full"
                            />
                        ) : (
                            <div className="flex items-center gap-2">
                                <h1 className="text-xl font-semibold text-slate-900 truncate">{selectedClient.name}</h1>
                                <button onClick={() => { setNameInput(selectedClient.name); setEditingName(true); }}
                                    className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors shrink-0">
                                    <Pencil className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}
                        <p className="text-sm text-slate-500 mt-0.5">{selectedClient.docs} files in repository</p>
                    </div>
                    <button
                        onClick={() => { setSelectMode(s => !s); setSelectedIds(new Set()); setBulkMoveTarget(''); setBulkMoveDest(''); }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors shrink-0 ${selectMode ? 'bg-primary/10 border-primary/30 text-primary' : 'border-slate-200 text-slate-600 hover:text-slate-900'}`}
                    >
                        <CheckSquare className="w-3.5 h-3.5" /> {selectMode ? 'Cancel' : 'Select'}
                    </button>
                    <button
                        onClick={() => setModal('delete-client')}
                        className="p-2 rounded-lg border border-red-200 text-red-400 hover:text-red-600 hover:border-red-300 hover:bg-red-50 transition-all shrink-0"
                        title="Delete client"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                    <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg shadow-sm shrink-0">
                        <button onClick={() => setViewMode('list')}
                            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${viewMode === 'list' ? 'bg-primary/10 text-primary' : 'text-slate-500 hover:text-slate-900'}`}>
                            <FileText className="w-3.5 h-3.5" /> List
                        </button>
                        <button onClick={() => setViewMode('grouped')}
                            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${viewMode === 'grouped' ? 'bg-primary/10 text-primary' : 'text-slate-500 hover:text-slate-900'}`}>
                            <Layers className="w-3.5 h-3.5" /> By Year
                        </button>
                    </div>
                </div>

                {viewMode === 'list' && (<>
                    <div className="flex flex-col sm:flex-row gap-3">
                        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg shadow-sm flex-wrap">
                            {availableTypes.map(type => (
                                <button key={type} onClick={() => setFileTypeFilter(type)}
                                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${fileTypeFilter === type ? 'bg-primary/10 text-primary' : 'text-slate-500 hover:text-slate-900'}`}>
                                    {type}
                                </button>
                            ))}
                        </div>
                        <div className="relative flex-1 sm:max-w-[240px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <input type="text" placeholder="Search within client…" value={subSearch} onChange={e => setSubSearch(e.target.value)}
                                className="w-full bg-white border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all shadow-sm" />
                        </div>
                    </div>

                    {selectMode && selectedIds.size > 0 && (
                        <div className="bg-slate-900 text-white rounded-xl px-4 py-3 flex items-center gap-3 flex-wrap">
                            <span className="text-sm font-medium">{selectedIds.size} selected</span>
                            <div className="flex-1" />
                            <select value={bulkMoveTarget} onChange={e => { setBulkMoveTarget(e.target.value); setBulkMoveDest(''); if (e.target.value === 'project') fetchAllProjects(); }}
                                className="bg-slate-800 border border-slate-600 rounded-lg px-2 py-1 text-xs text-white">
                                <option value="">Move to…</option>
                                <option value="client">Client</option>
                                <option value="project">Project</option>
                            </select>
                            {bulkMoveTarget && (
                                <select value={bulkMoveDest} onChange={e => setBulkMoveDest(e.target.value)}
                                    className="bg-slate-800 border border-slate-600 rounded-lg px-2 py-1 text-xs text-white">
                                    <option value="">Select…</option>
                                    {bulkMoveTarget === 'client'
                                        ? clients.map(c => <option key={c.name} value={c.name}>{c.name}</option>)
                                        : allProjects.map(p => <option key={p.name} value={p.name}>{p.name}</option>)
                                    }
                                </select>
                            )}
                            <button onClick={handleBulkMove} disabled={!bulkMoveDest || bulkMoving}
                                className="px-3 py-1.5 bg-primary text-slate-900 text-xs font-semibold rounded-lg disabled:opacity-50">
                                {bulkMoving ? 'Moving…' : 'Move'}
                            </button>
                        </div>
                    )}

                    <div className="premium-card overflow-hidden">
                        {visibleDocs.length > 0 ? (
                            <div className="divide-y divide-slate-100">
                                {visibleDocs.map(doc => (
                                    <PortalFileRow key={doc.id} doc={doc}
                                        onPreview={() => previewFile(doc)}
                                        onDeleteFile={() => openDeleteFile(doc)}
                                        clients={clients}
                                        allProjects={allProjects}
                                        onMoveClientConfirm={(d, val) => handleMoveFileDirect(d, { client: val })}
                                        onMoveProjectConfirm={(d, val) => handleMoveFileDirect(d, { project: val })}
                                        onFetchProjects={fetchAllProjects}
                                        actionLoading={actionLoading}
                                        selectMode={selectMode}
                                        isSelected={selectedIds.has(doc.id)}
                                        onToggleSelect={toggleSelect}
                                    />
                                ))}
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center py-20 text-center">
                                <FileText className="w-8 h-8 text-slate-300 mb-3" />
                                <p className="text-sm text-slate-500">No documents found</p>
                            </div>
                        )}
                    </div>
                </>)}

                {viewMode === 'grouped' && (
                    groupedLoading ? (
                        <div className="flex items-center justify-center py-24 gap-3 text-slate-400">
                            <Cog className="w-5 h-5 animate-spin" />
                            <span className="text-sm">Grouping files…</span>
                        </div>
                    ) : groupedFiles && Object.keys(groupedFiles).length > 0 ? (
                        <div className="space-y-4">
                            {Object.entries(groupedFiles).map(([year, fileTypes]) => (
                                <YearGroup key={year} year={year} fileTypes={fileTypes}
                                    onPreview={previewFile}
                                    onDeleteFile={openDeleteFile}
                                    clients={clients}
                                    allProjects={allProjects}
                                    onMoveClientConfirm={(d, val) => handleMoveFileDirect(d, { client: val })}
                                    onMoveProjectConfirm={(d, val) => handleMoveFileDirect(d, { project: val })}
                                    onFetchProjects={fetchAllProjects}
                                    actionLoading={actionLoading}
                                    selectMode={selectMode}
                                    selectedIds={selectedIds}
                                    onToggleSelect={toggleSelect}
                                />
                            ))}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center justify-center py-24 premium-card text-center">
                            <Calendar className="w-8 h-8 text-slate-300 mb-3" />
                            <p className="text-sm text-slate-500">No files to group</p>
                        </div>
                    )
                )}

                {/* Modals — rendered inside detail view */}

                {modal === 'delete-file' && (
                    <InlineModal title="Delete File" onClose={closeModal}>
                        <p className="text-sm text-slate-600 mb-4">
                            Delete <strong className="text-slate-900">{actionFile?.name}</strong>? This removes it from search results and cannot be undone.
                        </p>
                        <div className="flex justify-end gap-2">
                            <button onClick={closeModal} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900 rounded-lg transition-colors">Cancel</button>
                            <button onClick={handleDeleteFile} disabled={actionLoading}
                                className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50">
                                {actionLoading ? 'Deleting…' : 'Delete'}
                            </button>
                        </div>
                    </InlineModal>
                )}

                {modal === 'delete-client' && (
                    <InlineModal title="Delete Client" onClose={closeModal}>
                        <p className="text-sm text-slate-600 mb-4">
                            Delete <strong className="text-slate-900">{selectedClient?.name}</strong>? All {selectedClient?.docs} associated file(s) will be permanently removed. This cannot be undone.
                        </p>
                        <div className="flex justify-end gap-2">
                            <button onClick={closeModal} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900 rounded-lg transition-colors">Cancel</button>
                            <button onClick={handleDeleteClient} disabled={actionLoading}
                                className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50">
                                {actionLoading ? 'Deleting…' : 'Delete All Files'}
                            </button>
                        </div>
                    </InlineModal>
                )}
            </div>
        );
    }

    // ── Client list view ──────────────────────────────────────────────────────────
    return (
        <div className="max-w-5xl mx-auto space-y-6 animate-page-in">
            <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900">Clients</h1>
                    <p className="text-sm text-slate-500 mt-0.5">Browse client repositories and their documents</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input type="text" placeholder="Filter clients…" value={searchTerm} onChange={e => setSearchTerm(e.target.value)}
                            className="bg-white border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all w-48 shadow-sm" />
                    </div>
                    <button onClick={() => setModal('add')}
                        className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors shadow-sm shrink-0">
                        <Plus className="w-4 h-4" /> Add Client
                    </button>
                </div>
            </div>

            {isLoading ? (
                <div className="flex items-center justify-center py-24 gap-3 text-slate-400">
                    <Cog className="w-5 h-5 animate-spin" />
                    <span className="text-sm">Loading clients…</span>
                </div>
            ) : filteredClients.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredClients.map(client => (
                        <ClientCard key={client.name} {...client} onClick={() => setSelectedClient(client)} />
                    ))}
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center py-24 premium-card text-center">
                    <Building2 className="w-10 h-10 text-slate-300 mb-4" />
                    <p className="text-sm font-medium text-slate-500 mb-1">No clients found</p>
                    <p className="text-xs text-slate-400">Add a client or index documents to populate this page</p>
                </div>
            )}

            {modal === 'add' && (
                <InlineModal title="Add Client" onClose={closeModal}>
                    <input type="text" placeholder="Client name…" value={addName} onChange={e => setAddName(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleAddClient()}
                        autoFocus
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 mb-4" />
                    <div className="flex justify-end gap-2">
                        <button onClick={closeModal} className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900 rounded-lg transition-colors">Cancel</button>
                        <button onClick={handleAddClient} disabled={!addName.trim() || actionLoading}
                            className="px-4 py-2 text-sm bg-primary text-white rounded-lg hover:bg-primary-hover transition-colors disabled:opacity-50">
                            {actionLoading ? 'Creating…' : 'Create'}
                        </button>
                    </div>
                </InlineModal>
            )}
        </div>
    );
};

export default ClientsPage
