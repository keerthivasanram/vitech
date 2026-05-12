import React, { useState, useRef, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Bell, Search, User, Menu, LogOut, Zap, CheckCircle, AlertCircle, X, Trash2, FileUp, Tag, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import useUploadStore from '../store/useUploadStore';

function timeAgo(ts) {
    const diff = Math.floor((Date.now() - ts) / 1000);
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
}

const Header = ({ onMenuClick, isFocusMode }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, logout } = useAuth();
    const { notifications, markAllRead, removeNotification, clearAllNotifications } = useUploadStore();

    const [bellOpen, setBellOpen] = useState(false);
    const bellRef = useRef(null);

    const isSearch = location.pathname === '/search';
    const unread = notifications.filter(n => !n.read).length;

    // Close panel when clicking outside
    useEffect(() => {
        const handler = (e) => {
            if (bellRef.current && !bellRef.current.contains(e.target)) setBellOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const handleBellClick = () => {
        setBellOpen(o => !o);
        if (!bellOpen && unread > 0) markAllRead();
    };

    return (
        <header className={`relative z-40 items-center py-4 border-b border-slate-200/50 flex justify-between px-12 animate-sidebar-in transition-all duration-300 bg-white/80 backdrop-blur-md shrink-0 ${
            isFocusMode ? 'mb-4' : 'mb-8'
        }`}>
            {/* Left: Action */}
            <div className="flex items-center gap-6">
                {isFocusMode && (
                    <button
                        onClick={onMenuClick}
                        className="p-3 bg-white border border-slate-200 shadow-sm rounded-xl text-slate-500 hover:text-primary hover:border-primary/30 transition-all hover:scale-110 active:scale-95"
                    >
                        <Menu className="w-5 h-5" />
                    </button>
                )}

                <button
                    onClick={() => navigate('/search')}
                    className={`flex items-center gap-2 px-4 h-10 bg-white/80 backdrop-blur-md border shadow-sm rounded-2xl transition-all duration-300 hover:border-primary/30 ${
                        isSearch ? 'border-primary/40 text-primary' : 'border-slate-200 text-slate-500 hover:text-slate-700'
                    }`}
                >
                    <Search className="w-4 h-4" />
                    <span className="text-[9px] font-black uppercase tracking-widest hidden lg:block">Docs</span>
                </button>
            </div>

            {/* Right: User & Identity */}
            <div className="flex items-center gap-8">
                <div className="flex items-center gap-3">
                    {/* Bell with notification panel */}
                    <div className="relative" ref={bellRef}>
                        <button
                            onClick={handleBellClick}
                            className="relative text-slate-400 hover:text-primary transition-all hover:scale-110 active:scale-90 p-2 bg-slate-50 rounded-xl border border-slate-100"
                        >
                            <Bell className="w-5 h-5" />
                            {unread > 0 && (
                                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-red-500 border-2 border-white rounded-full" />
                            )}
                            {unread === 0 && notifications.length > 0 && (
                                <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-secondary border-2 border-white rounded-full" />
                            )}
                        </button>

                        {bellOpen && (
                            <div className="absolute right-0 top-12 w-80 bg-white border border-slate-200 rounded-xl shadow-2xl z-[9999] overflow-hidden">
                                {/* Panel header */}
                                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                                    <div className="flex items-center gap-2">
                                        <Bell className="w-3.5 h-3.5 text-slate-400" />
                                        <span className="text-xs font-semibold text-slate-700">Notifications</span>
                                        {notifications.length > 0 && (
                                            <span className="text-[10px] px-1.5 py-0.5 bg-slate-100 text-slate-500 rounded-full font-medium">
                                                {notifications.length}
                                            </span>
                                        )}
                                    </div>
                                    {notifications.length > 0 && (
                                        <button
                                            onClick={clearAllNotifications}
                                            className="flex items-center gap-1 text-[10px] text-slate-400 hover:text-red-500 transition-colors"
                                        >
                                            <Trash2 className="w-3 h-3" /> Clear all
                                        </button>
                                    )}
                                </div>

                                {/* Notification list */}
                                {notifications.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-10 text-center px-4">
                                        <Bell className="w-8 h-8 text-slate-200 mb-2" />
                                        <p className="text-xs text-slate-400">No notifications yet</p>
                                        <p className="text-[10px] text-slate-300 mt-0.5">Upload completions will appear here</p>
                                    </div>
                                ) : (
                                    <ul className="max-h-96 overflow-y-auto divide-y divide-slate-50">
                                        {notifications.map(n => (
                                            <li key={n.id} className={`px-4 py-3 hover:bg-slate-50 transition-colors ${!n.read ? 'bg-primary/[0.03]' : ''}`}>
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="flex items-start gap-2.5 min-w-0">
                                                        {/* Status icon */}
                                                        <div className={`mt-0.5 shrink-0 w-6 h-6 rounded-lg flex items-center justify-center ${
                                                            n.failed === 0 ? 'bg-emerald-50' : n.completed === 0 ? 'bg-red-50' : 'bg-amber-50'
                                                        }`}>
                                                            {n.failed === 0
                                                                ? <CheckCircle className="w-3.5 h-3.5 text-emerald-500" />
                                                                : n.completed === 0
                                                                    ? <AlertCircle className="w-3.5 h-3.5 text-red-500" />
                                                                    : <AlertCircle className="w-3.5 h-3.5 text-amber-500" />}
                                                        </div>

                                                        <div className="min-w-0 flex-1">
                                                            {/* Title */}
                                                            <p className="text-xs font-semibold text-slate-800 leading-tight">
                                                                {n.failed === 0
                                                                    ? `${n.completed} file${n.completed !== 1 ? 's' : ''} ingested`
                                                                    : n.completed === 0
                                                                        ? `All ${n.failed} file${n.failed !== 1 ? 's' : ''} failed`
                                                                        : `${n.completed} done, ${n.failed} failed`}
                                                            </p>

                                                            {/* Details row */}
                                                            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                                                                <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-500">
                                                                    <FileUp className="w-2.5 h-2.5" />
                                                                    {n.total} total
                                                                </span>

                                                                {n.failed > 0 && (
                                                                    <span className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md bg-red-50 text-red-500">
                                                                        <X className="w-2.5 h-2.5" />
                                                                        {n.failed} failed
                                                                    </span>
                                                                )}

                                                                <span className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md ${
                                                                    n.detectionMode === 'auto'
                                                                        ? 'bg-primary/10 text-primary'
                                                                        : 'bg-slate-100 text-slate-500'
                                                                }`}>
                                                                    {n.detectionMode === 'auto'
                                                                        ? <><Sparkles className="w-2.5 h-2.5" /> Auto detect</>
                                                                        : <><Tag className="w-2.5 h-2.5" /> Manual</>}
                                                                </span>
                                                            </div>

                                                            {/* Client / Project (manual mode) */}
                                                            {n.detectionMode === 'manual' && (n.clientName || n.projectName) && (
                                                                <div className="mt-1.5 space-y-0.5">
                                                                    {n.clientName && (
                                                                        <p className="text-[10px] text-slate-400 truncate">
                                                                            Client: <span className="font-medium text-slate-600">{n.clientName}</span>
                                                                        </p>
                                                                    )}
                                                                    {n.projectName && (
                                                                        <p className="text-[10px] text-slate-400 truncate">
                                                                            Project: <span className="font-medium text-slate-600">{n.projectName}</span>
                                                                        </p>
                                                                    )}
                                                                </div>
                                                            )}

                                                            <p className="text-[10px] text-slate-300 mt-1">{timeAgo(n.timestamp)}</p>
                                                        </div>
                                                    </div>

                                                    <button
                                                        onClick={() => removeNotification(n.id)}
                                                        className="shrink-0 mt-0.5 text-slate-300 hover:text-slate-500 transition-colors"
                                                    >
                                                        <X className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                )}

                                {/* Footer: link to upload */}
                                {notifications.length > 0 && (
                                    <div className="border-t border-slate-100 px-4 py-2">
                                        <button
                                            onClick={() => { setBellOpen(false); navigate('/upload'); }}
                                            className="text-[10px] text-primary hover:text-primary-hover transition-colors font-medium"
                                        >
                                            View upload page →
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <button className="text-slate-400 hover:text-primary transition-all hover:scale-110 active:scale-90 p-2 bg-slate-50 rounded-xl border border-slate-100">
                        <Zap className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex items-center gap-4 pl-8 border-l border-slate-200 group/user relative h-12">
                    <div className="text-right flex flex-col justify-center">
                        <p className="text-xs font-black text-slate-900 leading-none group-hover/user:text-primary transition-colors uppercase tracking-tight">
                            {user?.username || 'GUEST'}
                        </p>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tighter mt-1">
                            {user?.role || 'Awaiting Authorization'}
                        </p>
                    </div>

                    <div className="w-10 h-10 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-center group-hover/user:bg-primary group-hover/user:border-primary transition-all duration-500 shadow-sm overflow-hidden relative">
                        <User className="w-5 h-5 text-primary group-hover/user:text-white transition-all duration-500" />
                    </div>

                    <button
                        onClick={logout}
                        title="Sever Connection"
                        className="ml-2 p-2.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100 active:scale-90 group/logout"
                    >
                        <LogOut className="w-4 h-4 transition-transform group-hover/logout:translate-x-0.5" />
                    </button>
                </div>
            </div>
        </header>
    );
};

export default Header;
