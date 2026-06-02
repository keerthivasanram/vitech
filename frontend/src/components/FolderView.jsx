import React, { useEffect, useMemo, useState, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
    FolderPlus, ArrowRightLeft, Trash2, CheckSquare, X,
    FileText, Clock, Eye, MoreHorizontal, Loader2, Search as SearchIcon,
    ChevronLeft, Calendar, Upload as UploadIcon
} from 'lucide-react';
import { createPortal } from 'react-dom';
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig';
import Breadcrumb from './Breadcrumb';
import FolderCard from './FolderCard';
import NewFolderModal from './NewFolderModal';
import MoveTargetPicker from './MoveTargetPicker';

const EXT_LABEL = {
    pdf: 'PDF', docx: 'Word', doc: 'Word', xlsx: 'Excel', xls: 'Excel',
    pptx: 'PowerPoint', ppt: 'PowerPoint', txt: 'Text', csv: 'CSV',
    dwg: 'CAD', dxf: 'CAD', step: 'CAD', stp: 'CAD', iges: 'CAD', igs: 'CAD',
    stl: '3D', obj: '3D', jpg: 'Image', jpeg: 'Image', png: 'Image'
};
const EXT_COLOR = {
    pdf: 'text-red-600 bg-red-50 border-red-200',
    docx: 'text-blue-600 bg-blue-50 border-blue-200', doc: 'text-blue-600 bg-blue-50 border-blue-200',
    xlsx: 'text-emerald-600 bg-emerald-50 border-emerald-200', xls: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    pptx: 'text-orange-600 bg-orange-50 border-orange-200', ppt: 'text-orange-600 bg-orange-50 border-orange-200',
    csv: 'text-teal-600 bg-teal-50 border-teal-200', txt: 'text-slate-600 bg-slate-50 border-slate-200',
    dwg: 'text-violet-600 bg-violet-50 border-violet-200', dxf: 'text-violet-600 bg-violet-50 border-violet-200',
    step: 'text-violet-600 bg-violet-50 border-violet-200', stp: 'text-violet-600 bg-violet-50 border-violet-200'
};
const getExt = (name = '') => (name.split('.').pop() || '').toLowerCase();
const extLabel = ext => EXT_LABEL[ext] || ext.toUpperCase();
const extColor = ext => EXT_COLOR[ext] || 'text-slate-500 bg-slate-50 border-slate-200';

/**
 * Single file row inside the folder view. Matches the file list style of the
 * old Clients/Projects pages but with a "Move" affordance hooked into the
 * folder system instead of the legacy client/project picker.
 */
const FileRow = ({ file, onPreview, onMove, onDelete, selectable, selected, onToggleSelect }) => {
    const ext = getExt(file.name);
    const [menuOpen, setMenuOpen] = useState(false);
    const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });
    const btnRef = useRef(null);

    const handleMenu = (e) => {
        e.stopPropagation();
        if (btnRef.current) {
            const r = btnRef.current.getBoundingClientRect();
            setMenuPos({ top: r.bottom + 4, right: window.innerWidth - r.right });
        }
        setMenuOpen(true);
    };

    return (
        <div className={`flex items-center justify-between gap-3 py-3 px-3 rounded-lg transition-colors
            ${selected ? 'bg-primary/5' : 'hover:bg-slate-50'}`}>
            {selectable && (
                <input
                    type="checkbox"
                    checked={selected}
                    onChange={() => onToggleSelect?.(file.id)}
                    className="w-4 h-4 accent-primary shrink-0"
                />
            )}
            <div className={`px-2 py-0.5 text-[10px] font-bold border rounded uppercase ${extColor(ext)} shrink-0`}>
                {extLabel(ext)}
            </div>
            <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-slate-900 truncate">{file.name}</p>
                <div className="flex items-center gap-3 mt-0.5 text-[11px] text-slate-500">
                    <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {file.date ? new Date(file.date).toLocaleDateString() : '—'}
                    </span>
                    {file.year && (
                        <span className="flex items-center gap-1">
                            <Calendar className="w-3 h-3" />
                            {file.year}
                        </span>
                    )}
                    {file.size && <span>{file.size}</span>}
                </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
                <button onClick={() => onPreview?.(file)} className="p-2 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors">
                    <Eye className="w-4 h-4" />
                </button>
                <button ref={btnRef} onClick={handleMenu} className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors">
                    <MoreHorizontal className="w-4 h-4" />
                </button>
            </div>

            {menuOpen && createPortal(
                <>
                    <div className="fixed inset-0 z-[9998]" onClick={() => setMenuOpen(false)} />
                    <div
                        style={{ position: 'fixed', top: menuPos.top, right: menuPos.right, zIndex: 9999 }}
                        className="bg-white border border-slate-200 rounded-lg shadow-lg py-1 min-w-[160px]"
                    >
                        <button
                            onClick={() => { setMenuOpen(false); onMove?.(file); }}
                            className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                        >
                            <ArrowRightLeft className="w-3.5 h-3.5 text-slate-400" /> Move to folder
                        </button>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                            onClick={() => { setMenuOpen(false); onDelete?.(file); }}
                            className="w-full text-left px-3 py-2 text-xs text-red-600 hover:bg-red-50 flex items-center gap-2"
                        >
                            <Trash2 className="w-3.5 h-3.5" /> Delete file
                        </button>
                    </div>
                </>,
                document.body
            )}
        </div>
    );
};

const ConfirmModal = ({ title, message, confirmText = 'Delete', onConfirm, onClose, loading, danger = true }) => (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
        <div className="bg-white rounded-xl shadow-xl w-full max-w-sm" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
                <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 rounded">
                    <X className="w-4 h-4" />
                </button>
            </div>
            <div className="p-5 text-sm text-slate-600">{message}</div>
            <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/50 rounded-b-xl">
                <button onClick={onClose} className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button
                    onClick={onConfirm}
                    disabled={loading}
                    className={`px-3 py-1.5 text-xs font-medium text-white rounded-lg transition-colors disabled:opacity-50 flex items-center gap-1.5
                        ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-primary hover:bg-primary/90'}`}
                >
                    {loading && <Loader2 className="w-3 h-3 animate-spin" />}
                    {confirmText}
                </button>
            </div>
        </div>
    </div>
);

/**
 * The main browser body — shared by ClientFolderPage and ProjectFolderPage.
 *
 *   scope:         { kind: 'client'|'project', clientName, projectName? }
 *   folderId:      current folder ObjectId hex, or null when at root
 *   backTo:        URL for the up-arrow when no folder is open (e.g. /clients)
 *   buildFolderUrl: (folderId|null) => URL — builds the URL to navigate to a child folder
 */
const FolderView = ({ scope, folderId, backTo, buildFolderUrl }) => {
    const navigate = useNavigate();
    const [data, setData] = useState({ folders: [], files: [], breadcrumb: [] });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [modal, setModal] = useState(null);   // { kind, target? }
    const [selectMode, setSelectMode] = useState(false);
    const [selectedFiles, setSelectedFiles] = useState(new Set());
    const [selectedFolders, setSelectedFolders] = useState(new Set());
    const [actionLoading, setActionLoading] = useState(false);
    const [modalError, setModalError] = useState(null);

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
        'Content-Type': 'application/json'
    };

    const queryParams = useMemo(() => {
        const p = new URLSearchParams();
        if (scope.clientName) p.set('client', scope.clientName);
        if (scope.projectName) p.set('project', scope.projectName);
        if (folderId) p.set('parent_id', folderId);
        return p;
    }, [scope.clientName, scope.projectName, folderId]);

    const fetchLevel = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(getApiUrl(`/api/folders?${queryParams}`), { headers: authHeaders });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const json = await res.json();
            setData({
                folders: json.folders || [],
                files: json.files || [],
                breadcrumb: json.breadcrumb || []
            });
        } catch (e) {
            console.error('[FOLDER_VIEW_FETCH]', e);
            setError('Could not load this folder');
            setData({ folders: [], files: [], breadcrumb: [] });
        } finally {
            setLoading(false);
        }
    }, [queryParams]);

    useEffect(() => { fetchLevel(); }, [fetchLevel]);

    // ── Breadcrumb segments ──
    const breadcrumbSegments = useMemo(() => {
        const segs = [];
        if (scope.kind === 'client') {
            segs.push({ label: 'Clients', to: '/clients' });
            segs.push({ label: scope.clientName, to: `/clients/${encodeURIComponent(scope.clientName)}` });
        } else {
            segs.push({ label: 'Projects', to: '/projects' });
            segs.push({ label: scope.projectName, to: `/projects/${encodeURIComponent(scope.projectName)}` });
        }
        for (const c of data.breadcrumb) {
            segs.push({ label: c.name, to: buildFolderUrl(c.id) });
        }
        if (segs.length > 0) segs[segs.length - 1] = { ...segs[segs.length - 1], current: true };
        return segs;
    }, [data.breadcrumb, scope, buildFolderUrl]);

    // ── Actions ──

    const createFolder = async (name) => {
        setActionLoading(true);
        setModalError(null);
        try {
            const res = await fetch(getApiUrl('/api/folders'), {
                method: 'POST',
                headers: authHeaders,
                body: JSON.stringify({
                    name,
                    client: scope.clientName,
                    project: scope.projectName || null,
                    parent_id: folderId
                })
            });
            const json = await res.json();
            if (!res.ok) {
                setModalError(json.error || 'Could not create folder');
                return;
            }
            toast.success(`Folder "${name}" created`);
            setModal(null);
            fetchLevel();
        } catch (e) {
            setModalError('Network error');
        } finally {
            setActionLoading(false);
        }
    };

    const renameFolder = async (name) => {
        if (!modal?.target?.id) return;
        setActionLoading(true);
        setModalError(null);
        try {
            const res = await fetch(getApiUrl(`/api/folders/${modal.target.id}/rename`), {
                method: 'PUT',
                headers: authHeaders,
                body: JSON.stringify({ name })
            });
            const json = await res.json();
            if (!res.ok) {
                setModalError(json.error || 'Could not rename');
                return;
            }
            toast.success('Folder renamed');
            setModal(null);
            fetchLevel();
        } catch {
            setModalError('Network error');
        } finally {
            setActionLoading(false);
        }
    };

    const deleteFolderConfirmed = async (cascade) => {
        if (!modal?.target?.id) return;
        setActionLoading(true);
        try {
            const url = getApiUrl(`/api/folders/${modal.target.id}${cascade ? '?cascade=true' : ''}`);
            const res = await fetch(url, { method: 'DELETE', headers: authHeaders });
            const json = await res.json();
            if (!res.ok) {
                if (json.sub_folders > 0 || json.files > 0) {
                    // Re-open with cascade prompt
                    setModal({ kind: 'delete-folder-cascade', target: modal.target, counts: json });
                    return;
                }
                toast.error(json.error || 'Could not delete');
                return;
            }
            toast.success('Folder deleted');
            setModal(null);
            fetchLevel();
        } catch {
            toast.error('Network error');
        } finally {
            setActionLoading(false);
        }
    };

    const moveFile = async (fileId, newFolderId) => {
        const res = await fetch(getApiUrl(`/api/files/${encodeURIComponent(fileId)}/move`), {
            method: 'PUT',
            headers: authHeaders,
            body: JSON.stringify({ folder_id: newFolderId })
        });
        return res.ok;
    };

    const moveFolder = async (id, newParentId) => {
        const res = await fetch(getApiUrl(`/api/folders/${id}/move`), {
            method: 'PUT',
            headers: authHeaders,
            body: JSON.stringify({ new_parent_id: newParentId })
        });
        return res.ok;
    };

    const handleMoveSubmit = async (targetFolderId) => {
        setActionLoading(true);
        try {
            const t = modal?.target;
            if (modal?.kind === 'move-folder' && t) {
                const ok = await moveFolder(t.id, targetFolderId);
                if (!ok) { toast.error('Move failed'); return; }
                toast.success('Folder moved');
            } else if (modal?.kind === 'move-file' && t) {
                const ok = await moveFile(t.id, targetFolderId);
                if (!ok) { toast.error('Move failed'); return; }
                toast.success('File moved');
            } else if (modal?.kind === 'bulk-move') {
                let ok = 0, fail = 0;
                const folderPromises = [...selectedFolders].map(async id => {
                    if (await moveFolder(id, targetFolderId)) ok++; else fail++;
                });
                const filePromises = [...selectedFiles].map(async id => {
                    if (await moveFile(id, targetFolderId)) ok++; else fail++;
                });
                await Promise.all([...folderPromises, ...filePromises]);
                if (ok > 0) toast.success(`${ok} moved`);
                if (fail > 0) toast.error(`${fail} failed`);
                setSelectedFiles(new Set());
                setSelectedFolders(new Set());
                setSelectMode(false);
            }
            setModal(null);
            fetchLevel();
        } finally {
            setActionLoading(false);
        }
    };

    const deleteFile = async (file) => {
        if (!confirm(`Delete "${file.name}"? This cannot be undone.`)) return;
        try {
            const res = await fetch(getApiUrl(`/api/files/${encodeURIComponent(file.id)}`), {
                method: 'DELETE',
                headers: authHeaders
            });
            if (!res.ok) { toast.error('Delete failed'); return; }
            toast.success('File deleted');
            fetchLevel();
        } catch {
            toast.error('Network error');
        }
    };

    const previewFile = (file) => {
        // Mirror the dispatch logic from Clients.jsx — CAD opens dedicated viewer, office files
        // get their preview page, everything else streams via /api/upload/preview.
        const ext = getExt(file.name);
        const CAD = ['dwg', 'dxf', 'step', 'stp', 'iges', 'igs', 'stl', 'obj', 'sldprt', 'sldasm', 'slddrw'];
        const OFFICE = ['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'csv'];
        if (CAD.includes(ext)) {
            navigate(`/cad-preview/${encodeURIComponent(file.id)}`);
        } else if (OFFICE.includes(ext)) {
            navigate(`/office-preview/${encodeURIComponent(file.id)}`);
        } else {
            navigate(`/preview/${encodeURIComponent(file.id)}`);
        }
    };

    // Forbidden destinations when moving a folder = folder itself + its descendants.
    // For simple v1, just forbid the moved folder's own id; the backend enforces the rest.
    const forbidIds = useMemo(() => {
        const s = new Set();
        if (modal?.kind === 'move-folder' && modal?.target?.id) s.add(modal.target.id);
        if (modal?.kind === 'bulk-move') selectedFolders.forEach(id => s.add(id));
        return s;
    }, [modal, selectedFolders]);

    const anySelected = selectedFiles.size + selectedFolders.size > 0;

    // Navigate to the Upload page with this folder's scope so uploaded files land here.
    const goUpload = () => {
        const p = new URLSearchParams();
        if (scope.clientName) p.set('client', scope.clientName);
        if (scope.projectName) p.set('project', scope.projectName);
        if (folderId) p.set('folderId', folderId);
        const currentName = data.breadcrumb.length ? data.breadcrumb[data.breadcrumb.length - 1].name : '';
        if (currentName) p.set('folderName', currentName);
        navigate(`/upload?${p}`);
    };

    return (
        <div className="space-y-4">
            {/* Top bar: breadcrumb + action buttons */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                    <button
                        onClick={() => navigate(-1)}
                        className="p-2 rounded-lg text-slate-500 hover:text-primary hover:bg-primary/10 transition-colors shrink-0"
                        title="Back"
                    >
                        <ChevronLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0 flex-1">
                        <Breadcrumb segments={breadcrumbSegments} />
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        onClick={() => { setModalError(null); setModal({ kind: 'new-folder' }); }}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-primary hover:bg-primary/90 rounded-lg transition-colors"
                    >
                        <FolderPlus className="w-3.5 h-3.5" /> New folder
                    </button>
                    <button
                        onClick={goUpload}
                        className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                    >
                        <UploadIcon className="w-3.5 h-3.5" /> Upload here
                    </button>
                    <button
                        onClick={() => {
                            setSelectMode(!selectMode);
                            setSelectedFiles(new Set());
                            setSelectedFolders(new Set());
                        }}
                        className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors
                            ${selectMode ? 'bg-primary/10 text-primary border border-primary/30' : 'text-slate-600 hover:bg-slate-100 border border-slate-200'}`}
                    >
                        <CheckSquare className="w-3.5 h-3.5" /> {selectMode ? 'Cancel' : 'Select'}
                    </button>
                    {selectMode && anySelected && (
                        <>
                            <button
                                onClick={() => setModal({ kind: 'bulk-move' })}
                                className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                            >
                                <ArrowRightLeft className="w-3.5 h-3.5" /> Move ({selectedFiles.size + selectedFolders.size})
                            </button>
                        </>
                    )}
                </div>
            </div>

            {/* Loading + Error */}
            {loading && (
                <div className="flex items-center justify-center py-16 text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin" />
                </div>
            )}
            {!loading && error && (
                <div className="text-center py-16 text-red-500 text-sm">{error}</div>
            )}

            {!loading && !error && (
                <>
                    {/* Folders section */}
                    {data.folders.length > 0 && (
                        <section>
                            <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-2">
                                Folders <span className="text-slate-400">({data.folders.length})</span>
                            </h2>
                            <div className="premium-card divide-y divide-slate-100 overflow-hidden">
                                {data.folders.map(f => (
                                    <FolderCard
                                        key={f.id}
                                        folder={f}
                                        onOpen={(folder) => navigate(buildFolderUrl(folder.id))}
                                        onRename={(folder) => { setModalError(null); setModal({ kind: 'rename-folder', target: folder }); }}
                                        onMove={(folder) => setModal({ kind: 'move-folder', target: folder })}
                                        onDelete={(folder) => setModal({ kind: 'delete-folder', target: folder })}
                                        selectable={selectMode}
                                        selected={selectedFolders.has(f.id)}
                                        onToggleSelect={(id) => {
                                            const s = new Set(selectedFolders);
                                            s.has(id) ? s.delete(id) : s.add(id);
                                            setSelectedFolders(s);
                                        }}
                                    />
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Files section */}
                    <section>
                        <h2 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3">
                            Files <span className="text-slate-400">({data.files.length})</span>
                        </h2>
                        {data.files.length === 0 ? (
                            <div className="premium-card p-8 text-center">
                                <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                                <p className="text-sm text-slate-500">
                                    {data.folders.length === 0 ? 'This folder is empty' : 'No files at this level'}
                                </p>
                                <p className="text-xs text-slate-400 mt-1">Upload files or create sub-folders to organise them here.</p>
                            </div>
                        ) : (
                            <div className="premium-card divide-y divide-slate-100">
                                {data.files.map(file => (
                                    <FileRow
                                        key={file.id}
                                        file={file}
                                        onPreview={previewFile}
                                        onMove={(f) => setModal({ kind: 'move-file', target: f })}
                                        onDelete={deleteFile}
                                        selectable={selectMode}
                                        selected={selectedFiles.has(file.id)}
                                        onToggleSelect={(id) => {
                                            const s = new Set(selectedFiles);
                                            s.has(id) ? s.delete(id) : s.add(id);
                                            setSelectedFiles(s);
                                        }}
                                    />
                                ))}
                            </div>
                        )}
                    </section>
                </>
            )}

            {/* Modals */}
            {modal?.kind === 'new-folder' && (
                <NewFolderModal
                    mode="create"
                    onClose={() => setModal(null)}
                    onSubmit={createFolder}
                    submitting={actionLoading}
                    error={modalError}
                />
            )}
            {modal?.kind === 'rename-folder' && (
                <NewFolderModal
                    mode="rename"
                    initialName={modal.target?.name || ''}
                    onClose={() => setModal(null)}
                    onSubmit={renameFolder}
                    submitting={actionLoading}
                    error={modalError}
                />
            )}
            {(modal?.kind === 'move-folder' || modal?.kind === 'move-file' || modal?.kind === 'bulk-move') && (
                <MoveTargetPicker
                    client={scope.clientName}
                    project={scope.projectName}
                    title={
                        modal.kind === 'bulk-move'
                            ? `Move ${selectedFiles.size + selectedFolders.size} item(s) to…`
                            : modal.kind === 'move-folder'
                                ? `Move folder "${modal.target?.name}" to…`
                                : `Move "${modal.target?.name}" to…`
                    }
                    forbidIds={forbidIds}
                    onClose={() => setModal(null)}
                    onSubmit={handleMoveSubmit}
                    submitting={actionLoading}
                />
            )}
            {modal?.kind === 'delete-folder' && (
                <ConfirmModal
                    title={`Delete "${modal.target?.name}"?`}
                    message="This folder must be empty. If it contains sub-folders or files, you'll be asked whether to cascade-delete them."
                    onConfirm={() => deleteFolderConfirmed(false)}
                    onClose={() => setModal(null)}
                    loading={actionLoading}
                />
            )}
            {modal?.kind === 'delete-folder-cascade' && (
                <ConfirmModal
                    title={`Cascade delete "${modal.target?.name}"?`}
                    message={`This will permanently delete ${modal.counts?.sub_folders || 0} sub-folder(s) and ${modal.counts?.files || 0} file(s) inside. This cannot be undone.`}
                    confirmText="Delete everything"
                    onConfirm={() => deleteFolderConfirmed(true)}
                    onClose={() => setModal(null)}
                    loading={actionLoading}
                />
            )}
        </div>
    );
};

export default FolderView;
