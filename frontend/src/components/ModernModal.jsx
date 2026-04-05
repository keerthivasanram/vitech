import React, { useState } from 'react';
import { ShieldCheck, AlertCircle, Plus, X } from 'lucide-react';

const ModernModal = ({ isOpen, type, title, message, placeholder, confirmText, cancelText, onConfirm, onCancel, showCancel = true }) => {
    const [localInput, setLocalInput] = useState('');
    
    if (!isOpen) return null;

    const handleConfirm = () => { 
        onConfirm(localInput); 
        setLocalInput(''); 
    };

    const handleCancel = () => { 
        onCancel(); 
        setLocalInput(''); 
    };

    return (
        <div className="fixed inset-0 z-[200] flex items-start justify-center p-8 pt-24 animate-fade-in group/modal">
            {/* Overlay */}
            <div className="absolute inset-0 bg-slate-900/60 transition-all" onClick={handleCancel} />
            
            {/* Modal Body */}
            <div className="relative w-full max-w-md bg-white rounded-[2.5rem] border border-slate-200 shadow-2xl overflow-hidden animate-scale-in flex flex-col">
                <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 -mr-16 -mt-16 rounded-full pointer-events-none" />
                
                <div className="p-8 relative z-10">
                    <div className="flex items-center gap-4 mb-6">
                        <div className={`w-12 h-12 flex items-center justify-center rounded-2xl ${
                            type === 'error' ? 'bg-red-50 text-red-500' : 
                            type === 'prompt' ? 'bg-primary/10 text-primary' : 
                            type === 'success' ? 'bg-emerald-50 text-emerald-600' :
                            'bg-amber-50 text-amber-600'
                        }`}>
                            {type === 'error' ? <AlertCircle className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
                        </div>
                        <h2 className="text-xl font-black text-slate-900 uppercase tracking-tighter">{title}</h2>
                    </div>

                    <div className="text-[10px] text-slate-500 font-bold leading-relaxed mb-8 uppercase tracking-[0.15em] opacity-80 whitespace-pre-wrap">
                        {message}
                    </div>

                    {type === 'prompt' && (
                        <div className="mb-8 relative group">
                            <input 
                                type={placeholder?.toLowerCase().includes('password') ? 'password' : 'text'} 
                                value={localInput} 
                                onChange={(e) => setLocalInput(e.target.value)} 
                                placeholder={placeholder} 
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-4 text-[10px] font-black focus:ring-4 focus:ring-primary/10 border-primary/20 outline-none transition-all placeholder:text-slate-300 uppercase tracking-widest shadow-inner group-hover/modal:bg-white" 
                                autoFocus 
                                onKeyDown={(e) => e.key === 'Enter' && handleConfirm()} 
                            />
                        </div>
                    )}

                    <div className="flex gap-3 mt-4">
                        {showCancel && (
                            <button 
                                onClick={handleCancel} 
                                className="flex-1 py-4 text-[9px] font-black uppercase tracking-widest text-slate-400 hover:text-slate-900 transition-all bg-slate-50 rounded-xl border border-slate-200 active:scale-95 flex items-center justify-center gap-2"
                            >
                                <X className="w-3.5 h-3.5" />
                                {cancelText || 'Cancel'}
                            </button>
                        )}
                        <button 
                            onClick={handleConfirm} 
                            className={`flex-1 py-4 text-[9px] font-black uppercase tracking-widest text-white transition-all rounded-xl shadow-lg shadow-primary/20 hover:brightness-110 active:scale-95 flex items-center justify-center gap-2 ${
                                type === 'error' ? 'bg-red-500 shadow-red-500/20' : 
                                type === 'success' ? 'bg-emerald-500 shadow-emerald-500/20' :
                                'bg-primary'
                            }`}
                        >
                            {confirmText || 'Confirm Action'} 
                            <Plus className="w-3 h-3" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ModernModal;
