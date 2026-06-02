import React, { useState, useEffect, useRef } from 'react';
import { X, FolderPlus, Loader2 } from 'lucide-react';

/**
 * Two roles for this modal:
 *   - mode='create'  → "New folder" with name input
 *   - mode='rename'  → "Rename folder" pre-populated with existing name
 */
const NewFolderModal = ({
    mode = 'create',
    initialName = '',
    onClose,
    onSubmit,
    submitting = false,
    error = null
}) => {
    const [name, setName] = useState(initialName);
    const inputRef = useRef(null);

    useEffect(() => { inputRef.current?.focus(); inputRef.current?.select(); }, []);

    const submit = () => {
        const v = (name || '').trim();
        if (!v) return;
        onSubmit?.(v);
    };

    return (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
            <div
                className="bg-white rounded-xl shadow-xl w-full max-w-sm"
                onClick={e => e.stopPropagation()}
            >
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                        <FolderPlus className="w-4 h-4 text-primary" />
                        <h3 className="text-sm font-semibold text-slate-900">
                            {mode === 'rename' ? 'Rename folder' : 'New folder'}
                        </h3>
                    </div>
                    <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="p-5 space-y-3">
                    <label className="block text-xs font-medium text-slate-600">Folder name</label>
                    <input
                        ref={inputRef}
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') submit(); if (e.key === 'Escape') onClose?.(); }}
                        placeholder="e.g. Drawings"
                        maxLength={100}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary"
                    />
                    {error && <p className="text-xs text-red-600">{error}</p>}
                </div>

                <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/50 rounded-b-xl">
                    <button
                        onClick={onClose}
                        className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={submit}
                        disabled={!name.trim() || submitting}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-primary hover:bg-primary/90 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                    >
                        {submitting && <Loader2 className="w-3 h-3 animate-spin" />}
                        {mode === 'rename' ? 'Save' : 'Create'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default NewFolderModal;
