import React, { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, StopCircle, Paperclip } from 'lucide-react';

const ChatInput = ({ onSend, isLoading, onStop }) => {
    const [input, setInput] = useState('');
    const textareaRef = useRef(null);

    // Auto-resize textarea
    useEffect(() => {
        if (textareaRef.current) {
            textareaRef.current.style.height = 'auto';
            textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
        }
    }, [input]);

    const handleSend = () => {
        if (input.trim()) {
            if (isLoading && onStop) {
                onStop();
            }
            // Small timeout to allow state to settle after stop
            setTimeout(() => {
                onSend(input);
                setInput('');
            }, 10);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    return (
        <div className="w-full max-w-4xl mx-auto px-4 pb-8">
            <div className="relative bg-white border border-slate-200 rounded-2xl p-2 focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10 transition-all shadow-sm">
                <textarea
                    ref={textareaRef}
                    rows="1"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder="Message Vitech Neural Engine..."
                    className="w-full bg-transparent border-none outline-none py-3 px-4 pr-12 text-sm text-slate-900 placeholder-slate-400 resize-none font-medium custom-scrollbar"
                />
                
                <div className="flex items-center justify-between px-2 py-2 border-t border-slate-200 mt-2">
                    <div className="flex gap-1">
                        <button className="p-2 hover:bg-slate-50 text-slate-400 hover:text-primary transition-all rounded-lg">
                            <Paperclip className="w-4 h-4" />
                        </button>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className={`px-3 py-1 bg-primary/10 border border-primary/20 rounded-full flex items-center gap-2 ${isLoading ? 'animate-pulse' : 'hidden'}`}>
                            <Sparkles className="w-3 h-3 text-primary" />
                            <span className="text-[8px] font-black text-primary uppercase tracking-[0.2em]">Neural Processing</span>
                        </div>

                        {isLoading ? (
                            <button
                                onClick={onStop}
                                className="p-2.5 bg-red-500 text-white rounded-xl hover:bg-red-600 transition-all shadow-sm"
                            >
                                <StopCircle className="w-5 h-5" />
                            </button>
                        ) : (
                            <button
                                onClick={handleSend}
                                disabled={!input.trim()}
                                className={`p-2.5 rounded-xl transition-all shadow-sm ${
                                    input.trim() 
                                        ? 'bg-primary text-white hover:bg-primary-hover shadow-primary/20 hover:-translate-y-0.5' 
                                        : 'bg-slate-50 text-slate-400 cursor-not-allowed border border-slate-200'
                                }`}
                            >
                                <Send className="w-5 h-5" />
                            </button>
                        )}
                    </div>
                </div>
            </div>
            <p className="text-[9px] text-center text-slate-500 font-bold uppercase tracking-widest mt-4">
                Neural Intelligence can make mistakes. Check important information.
            </p>
        </div>
    );
};

export default ChatInput;
