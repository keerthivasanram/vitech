import React, { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig';
import toast from 'react-hot-toast';
import {
    Search, Cog, ChevronRight, Plus, Trash2, FolderOpen,
    Clock, X, ArrowLeft, Pencil, Loader2
} from 'lucide-react';
import FolderView from '../components/FolderView';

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

const ProjectCard = ({ name, docs, lastActivity, onClick }) => (
    <button
        onClick={onClick}
        className="w-full text-left premium-card p-5 hover:border-primary/30 transition-all group"
    >
        <div className="flex items-start justify-between mb-4">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <FolderOpen className="w-5 h-5" />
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

// ─── Projects List Page ──────────────────────────────────────────────────────

const ProjectsListPage = () => {
    const navigate = useNavigate();
    const [projects, setProjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [modal, setModal] = useState(null);
    const [addName, setAddName] = useState('');
    const [actionLoading, setActionLoading] = useState(false);

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
        'Content-Type': 'application/json'
    };

    useEffect(() => { fetchProjects(); }, []);

    const fetchProjects = async () => {
        try {
            const res = await fetch(getApiUrl('/api/projects'), { headers: authHeaders });
            const data = await res.json();
            setProjects(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error('Failed to load projects:', err);
        } finally {
            setLoading(false);
        }
    };

    const handleAdd = async () => {
        if (!addName.trim()) return;
        setActionLoading(true);
        try {
            const res = await fetch(getApiUrl('/api/projects'), {
                method: 'POST', headers: authHeaders,
                body: JSON.stringify({ name: addName.trim() })
            });
            if (res.ok) {
                toast.success(`Project "${addName.trim()}" created`);
                setModal(null); setAddName('');
                fetchProjects();
            } else toast.error('Failed to create project');
        } catch { toast.error('Network error'); }
        finally { setActionLoading(false); }
    };

    const filteredProjects = projects.filter(p => {
        const kws = searchTerm.toLowerCase().split(' ').filter(Boolean);
        return kws.length === 0 || kws.every(kw => p.name.toLowerCase().includes(kw));
    });

    return (
        <div className="max-w-5xl mx-auto space-y-6 animate-page-in">
            <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900">Projects</h1>
                    <p className="text-sm text-slate-500 mt-0.5">Browse projects and their documents</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Filter projects…"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                            className="bg-white border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all w-48 shadow-sm"
                        />
                    </div>
                    <button
                        onClick={() => setModal('add')}
                        className="flex items-center gap-2 px-4 py-2 bg-primary text-white text-sm font-medium rounded-lg hover:bg-primary-hover transition-colors shadow-sm shrink-0"
                    >
                        <Plus className="w-4 h-4" /> Add Project
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="flex items-center justify-center py-24 gap-3 text-slate-400">
                    <Cog className="w-5 h-5 animate-spin" />
                    <span className="text-sm">Loading projects…</span>
                </div>
            ) : filteredProjects.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredProjects.map(project => (
                        <ProjectCard
                            key={project.name}
                            {...project}
                            onClick={() => navigate(`/projects/${encodeURIComponent(project.name)}`)}
                        />
                    ))}
                </div>
            ) : (
                <div className="premium-card p-16 text-center">
                    <FolderOpen className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-sm text-slate-500">No projects yet</p>
                    <p className="text-xs text-slate-400 mt-1">Click "Add Project" to create your first project.</p>
                </div>
            )}

            {modal === 'add' && (
                <InlineModal title="Add New Project" onClose={() => { setModal(null); setAddName(''); }}>
                    <input
                        type="text"
                        autoFocus
                        value={addName}
                        onChange={e => setAddName(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleAdd()}
                        placeholder="Project name"
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg mb-4 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                    />
                    <div className="flex justify-end gap-2">
                        <button onClick={() => { setModal(null); setAddName(''); }} className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                        <button
                            onClick={handleAdd}
                            disabled={!addName.trim() || actionLoading}
                            className="px-3 py-1.5 text-xs font-medium text-white bg-primary hover:bg-primary/90 rounded-lg disabled:opacity-50 flex items-center gap-1.5"
                        >
                            {actionLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                            Create
                        </button>
                    </div>
                </InlineModal>
            )}
        </div>
    );
};

// ─── Project Folder Page ────────────────────────────────────────────────────

export const ProjectFolderPage = () => {
    const { projectName, folderId } = useParams();
    const decoded = decodeURIComponent(projectName || '');
    const navigate = useNavigate();
    const [editing, setEditing] = useState(false);
    const [nameInput, setNameInput] = useState(decoded);
    const [showDelete, setShowDelete] = useState(false);
    const [actionLoading, setActionLoading] = useState(false);

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`,
        'Content-Type': 'application/json'
    };

    const handleRename = async () => {
        const newName = (nameInput || '').trim();
        if (!newName || newName === decoded) { setEditing(false); return; }
        setActionLoading(true);
        try {
            const res = await fetch(
                getApiUrl(`/api/projects/${encodeURIComponent(decoded)}/rename`),
                { method: 'PUT', headers: authHeaders, body: JSON.stringify({ newName }) }
            );
            if (res.ok) {
                toast.success('Project renamed');
                navigate(`/projects/${encodeURIComponent(newName)}`, { replace: true });
            } else toast.error('Rename failed');
        } catch { toast.error('Network error'); }
        finally { setActionLoading(false); setEditing(false); }
    };

    const handleDelete = async () => {
        setActionLoading(true);
        try {
            const res = await fetch(
                getApiUrl(`/api/projects/${encodeURIComponent(decoded)}`),
                { method: 'DELETE', headers: authHeaders }
            );
            const data = await res.json();
            if (data.success) {
                toast.success(`Project deleted — ${data.deletedFiles || 0} file(s) removed`);
                navigate('/projects');
            } else toast.error('Delete failed');
        } catch { toast.error('Network error'); }
        finally { setActionLoading(false); setShowDelete(false); }
    };

    const buildFolderUrl = (fid) =>
        fid ? `/projects/${encodeURIComponent(decoded)}/folder/${fid}`
            : `/projects/${encodeURIComponent(decoded)}`;

    const isRoot = !folderId;

    return (
        <div className="max-w-5xl mx-auto space-y-4 animate-page-in">
            {isRoot && (
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        onClick={() => navigate('/projects')}
                        className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:border-slate-300 transition-all"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="flex-1 min-w-0">
                        {editing ? (
                            <input
                                autoFocus
                                value={nameInput}
                                onChange={e => setNameInput(e.target.value)}
                                onBlur={handleRename}
                                onKeyDown={e => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') setEditing(false); }}
                                className="text-xl font-semibold text-slate-900 bg-transparent border-b-2 border-primary outline-none w-full"
                            />
                        ) : (
                            <div className="flex items-center gap-2">
                                <h1 className="text-xl font-semibold text-slate-900 truncate">{decoded}</h1>
                                <button
                                    onClick={() => { setNameInput(decoded); setEditing(true); }}
                                    className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors shrink-0"
                                >
                                    <Pencil className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}
                        <p className="text-xs text-slate-500 mt-0.5">Project workspace</p>
                    </div>
                    <button
                        onClick={() => setShowDelete(true)}
                        className="p-2 rounded-lg border border-red-200 text-red-400 hover:text-red-600 hover:border-red-300 hover:bg-red-50 transition-all shrink-0"
                        title="Delete project"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            )}

            <FolderView
                scope={{ kind: 'project', projectName: decoded }}
                folderId={folderId || null}
                buildFolderUrl={buildFolderUrl}
            />

            {showDelete && (
                <InlineModal title="Delete Project" onClose={() => setShowDelete(false)}>
                    <p className="text-sm text-slate-600 mb-4">
                        Delete <strong className="text-slate-900">{decoded}</strong>? All files in every folder under
                        this project will be permanently removed. This cannot be undone.
                    </p>
                    <div className="flex justify-end gap-2">
                        <button
                            onClick={() => setShowDelete(false)}
                            className="px-4 py-2 text-sm text-slate-600 hover:text-slate-900 rounded-lg transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={handleDelete}
                            disabled={actionLoading}
                            className="px-4 py-2 text-sm bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50 flex items-center gap-1.5"
                        >
                            {actionLoading && <Loader2 className="w-3 h-3 animate-spin" />}
                            Delete All Files
                        </button>
                    </div>
                </InlineModal>
            )}
        </div>
    );
};

export default ProjectsListPage;
