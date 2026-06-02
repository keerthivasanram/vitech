import React, { useEffect, useMemo, useState } from 'react';
import { X, FolderOpen, ChevronRight, Loader2, ArrowRightLeft, Home } from 'lucide-react';
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig';

/**
 * Modal that lists the full folder tree under (client, project) and lets the user
 * pick a destination. Returns the chosen folder_id (or null = project root) via onSubmit.
 *
 *   forbidIds: a Set of folder ids that cannot be chosen (e.g. when moving a folder,
 *              its own subtree must be excluded).
 *   currentFolderId: the folder the user is currently in (we still allow it because
 *              "move to root" is just clearing folder_id, but visually we disable it).
 */
const MoveTargetPicker = ({
    client,
    project,
    title = 'Move to…',
    forbidIds = new Set(),
    onClose,
    onSubmit,
    submitting = false
}) => {
    const [tree, setTree] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedId, setSelectedId] = useState(null);   // null = project root

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
    };

    useEffect(() => {
        let alive = true;
        (async () => {
            try {
                const params = new URLSearchParams({ client });
                if (project) params.set('project', project);
                const res = await fetch(getApiUrl(`/api/folders/tree/all?${params}`), { headers: authHeaders });
                const data = await res.json();
                if (alive) setTree(Array.isArray(data.folders) ? data.folders : []);
            } catch {
                if (alive) setTree([]);
            } finally {
                if (alive) setLoading(false);
            }
        })();
        return () => { alive = false; };
    }, [client, project]);

    // Build a parent → children map for tree rendering
    const childrenByParent = useMemo(() => {
        const m = new Map();
        for (const f of tree) {
            const key = f.parent_id || 'ROOT';
            if (!m.has(key)) m.set(key, []);
            m.get(key).push(f);
        }
        for (const arr of m.values()) arr.sort((a, b) => a.name.localeCompare(b.name));
        return m;
    }, [tree]);

    const renderNode = (folder, depth) => {
        const disabled = forbidIds.has(folder.id);
        const isSelected = selectedId === folder.id;
        const kids = childrenByParent.get(folder.id) || [];
        return (
            <div key={folder.id}>
                <button
                    onClick={() => !disabled && setSelectedId(folder.id)}
                    disabled={disabled}
                    className={`w-full text-left flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors
                        ${disabled ? 'text-slate-300 cursor-not-allowed' : isSelected ? 'bg-primary/10 text-primary font-medium' : 'text-slate-700 hover:bg-slate-50'}`}
                    style={{ paddingLeft: 8 + depth * 16 }}
                >
                    <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{folder.name}</span>
                    {kids.length > 0 && <span className="text-[10px] text-slate-400 ml-auto">{kids.length}</span>}
                </button>
                {kids.map(child => renderNode(child, depth + 1))}
            </div>
        );
    };

    const rootChildren = childrenByParent.get('ROOT') || [];

    return (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div
                className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[80vh] flex flex-col"
                onClick={e => e.stopPropagation()}
            >
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 shrink-0">
                    <div className="flex items-center gap-2">
                        <ArrowRightLeft className="w-4 h-4 text-primary" />
                        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
                    </div>
                    <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="px-5 py-3 border-b border-slate-100 text-[11px] text-slate-500 shrink-0">
                    Destination: <span className="font-medium text-slate-700">{client}{project ? ` › ${project}` : ''}</span>
                </div>

                <div className="flex-1 overflow-y-auto p-3">
                    {loading ? (
                        <div className="flex items-center justify-center py-8 text-slate-400">
                            <Loader2 className="w-4 h-4 animate-spin" />
                        </div>
                    ) : (
                        <div className="space-y-0.5">
                            {/* Project root option */}
                            <button
                                onClick={() => setSelectedId(null)}
                                className={`w-full text-left flex items-center gap-2 px-2 py-1.5 rounded text-xs transition-colors
                                    ${selectedId === null ? 'bg-primary/10 text-primary font-medium' : 'text-slate-700 hover:bg-slate-50'}`}
                            >
                                <Home className="w-3.5 h-3.5 shrink-0" />
                                <span className="italic">Project root</span>
                            </button>

                            {rootChildren.length === 0 && (
                                <p className="text-center text-xs text-slate-400 py-4">No folders yet</p>
                            )}
                            {rootChildren.map(folder => renderNode(folder, 0))}
                        </div>
                    )}
                </div>

                <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/50 rounded-b-xl shrink-0">
                    <button
                        onClick={onClose}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={() => onSubmit?.(selectedId)}
                        disabled={submitting}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-primary hover:bg-primary/90 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                    >
                        {submitting && <Loader2 className="w-3 h-3 animate-spin" />}
                        Move here
                    </button>
                </div>
            </div>
        </div>
    );
};

export default MoveTargetPicker;
