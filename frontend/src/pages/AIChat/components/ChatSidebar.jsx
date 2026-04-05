import React from 'react';
import { MessageSquare, Plus, Trash2, Clock } from 'lucide-react';

const ChatSidebar = ({ conversations, activeId, onSelect, onNewChat, onDeleteChat }) => {
    return (
        <div className="w-64 flex-shrink-0 border-r border-slate-200 bg-slate-50 flex flex-col h-full animate-sidebar-in shadow-sm z-10">
            <div className="p-4 border-b border-slate-200 bg-white">
                <button
                    onClick={onNewChat}
                    className="w-full flex items-center gap-3 px-4 py-3 bg-primary text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-primary-hover transition-all shadow-sm shadow-primary/20"
                >
                    <Plus className="w-4 h-4" />
                    New Neural Chat
                </button>
            </div>

            <div className="flex-1 overflow-y-auto px-3 space-y-2 custom-scrollbar bg-slate-50 pt-4">
                <div className="px-3 py-2 text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-2 flex items-center gap-2">
                    <Clock className="w-3 h-3" />
                    Recent History
                </div>
                
                {conversations.length === 0 ? (
                    <div className="px-4 py-8 text-center">
                        <p className="text-[10px] text-slate-500 font-bold uppercase tracking-widest leading-loose">
                            No neural sessions indexed yet.
                        </p>
                    </div>
                ) : (
                    conversations.map((chat) => (
                        <div
                            key={chat.id}
                            className={`group relative flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer transition-all border shadow-sm ${
                                activeId === chat.id
                                    ? 'bg-primary/5 border-primary/20 text-slate-900'
                                    : 'border-transparent text-slate-600 bg-white hover:border-slate-200 hover:text-slate-900'
                            }`}
                            onClick={() => onSelect(chat.id)}
                        >
                            <MessageSquare className={`w-4 h-4 flex-shrink-0 ${activeId === chat.id ? 'text-primary' : 'text-slate-400 group-hover:text-primary transition-colors'}`} />
                            <div className="flex-1 min-w-0">
                                <p className="text-[11px] font-bold truncate leading-none">
                                    {chat.title || 'Untitled Session'}
                                </p>
                                <p className="text-[9px] text-slate-500 font-medium mt-1">
                                    {chat.date}
                                </p>
                            </div>
                            <button
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onDeleteChat(chat.id);
                                }}
                                className="opacity-0 group-hover:opacity-100 p-1.5 hover:bg-red-50 text-slate-400 hover:text-red-500 rounded-lg transition-all"
                            >
                                <Trash2 className="w-3 h-3" />
                            </button>
                        </div>
                    ))
                )}
            </div>

            <div className="p-4 border-t border-slate-200 bg-white">
                <div className="flex items-center gap-3 px-4 py-3 bg-slate-50 rounded-xl border border-slate-200 shadow-sm">
                    <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20 shadow-sm">
                        <span className="text-[10px] font-black text-primary">V</span>
                    </div>
                    <div className="min-w-0">
                        <p className="text-[10px] font-black text-slate-800 uppercase tracking-tight">Vitech Brain</p>
                        <p className="text-[8px] font-bold text-slate-500 uppercase tracking-tighter">v2.0 Neural Core</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ChatSidebar;
