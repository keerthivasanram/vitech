import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
    Folder, MoreHorizontal, Pencil, Trash2, ArrowRightLeft, ChevronRight
} from 'lucide-react';

/**
 * Single folder ROW — compact, Windows-Explorer style.
 *   - Single click → open (calls onOpen)
 *   - Three-dot menu → rename / move / delete
 * One line: [icon] name ............. date · counts   [⋮]
 */
const FolderCard = ({
    folder,
    onOpen,
    onRename,
    onMove,
    onDelete,
    selectable = false,
    selected = false,
    onToggleSelect
}) => {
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

    const counts = [];
    if (folder.sub_folder_count > 0) counts.push(`${folder.sub_folder_count} folder${folder.sub_folder_count === 1 ? '' : 's'}`);
    if (folder.file_count > 0) counts.push(`${folder.file_count} file${folder.file_count === 1 ? '' : 's'}`);
    const date = folder.updated_at || folder.created_at;

    return (
        <div
            onClick={() => selectable ? onToggleSelect?.(folder.id) : onOpen?.(folder)}
            className={`group flex items-center gap-3 px-3 py-2 cursor-pointer transition-colors
                ${selected ? 'bg-primary/5' : 'hover:bg-slate-50'}`}
        >
            {selectable && (
                <input
                    type="checkbox"
                    checked={selected}
                    readOnly
                    className="w-4 h-4 accent-primary shrink-0"
                />
            )}
            <Folder className="w-5 h-5 text-amber-500 fill-amber-200 shrink-0" />
            <span className="text-sm font-medium text-slate-800 group-hover:text-primary transition-colors truncate flex-1 min-w-0">
                {folder.name}
            </span>
            {counts.length > 0 && (
                <span className="hidden sm:inline text-[11px] text-slate-400 shrink-0">{counts.join(' · ')}</span>
            )}
            {date && (
                <span className="hidden md:inline text-[11px] text-slate-400 shrink-0 w-36 text-right">
                    {new Date(date).toLocaleDateString()}
                </span>
            )}
            {!selectable ? (
                <button
                    ref={btnRef}
                    onClick={handleMenu}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-all shrink-0"
                >
                    <MoreHorizontal className="w-4 h-4" />
                </button>
            ) : (
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
            )}

            {menuOpen && createPortal(
                <>
                    <div className="fixed inset-0 z-[9998]" onClick={(e) => { e.stopPropagation(); setMenuOpen(false); }} />
                    <div
                        style={{ position: 'fixed', top: menuPos.top, right: menuPos.right, zIndex: 9999 }}
                        className="bg-white border border-slate-200 rounded-lg shadow-lg py-1 min-w-[160px]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            onClick={() => { setMenuOpen(false); onRename?.(folder); }}
                            className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                        >
                            <Pencil className="w-3.5 h-3.5 text-slate-400" /> Rename
                        </button>
                        <button
                            onClick={() => { setMenuOpen(false); onMove?.(folder); }}
                            className="w-full text-left px-3 py-2 text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2"
                        >
                            <ArrowRightLeft className="w-3.5 h-3.5 text-slate-400" /> Move
                        </button>
                        <div className="my-1 border-t border-slate-100" />
                        <button
                            onClick={() => { setMenuOpen(false); onDelete?.(folder); }}
                            className="w-full text-left px-3 py-2 text-xs text-red-600 hover:bg-red-50 flex items-center gap-2"
                        >
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                    </div>
                </>,
                document.body
            )}
        </div>
    );
};

export default FolderCard;
