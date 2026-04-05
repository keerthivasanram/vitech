import React from 'react';
import { User, Cpu, Copy, Check, ThumbsUp, ThumbsDown, ExternalLink } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

// Inline markdown: **bold** and *italic*
const formatInline = (text) => {
    if (!text) return text;
    const parts = text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
    return parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={i} className="font-black text-slate-900">{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
            return <em key={i} className="italic text-slate-600">{part.slice(1, -1)}</em>;
        }
        return part;
    });
};

const ChatMessage = ({ message }) => {
    const isAi = message.role === 'ai';
    const [copied, setCopied] = React.useState(false);
    const navigate = useNavigate();

    const handleCopy = () => {
        navigator.clipboard.writeText(message.text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    return (
        <div className={`flex w-full mb-8 group animate-scale-in ${isAi ? 'justify-start' : 'justify-end'}`}>
            <div className={`flex max-w-[85%] gap-4 ${isAi ? 'flex-row' : 'flex-row-reverse'}`}>
                {/* Avatar Icon */}
                <div className={`w-10 h-10 rounded-2xl flex-shrink-0 flex items-center justify-center border shadow-sm ${
                    isAi 
                        ? 'bg-primary/10 border-primary/20 text-primary' 
                        : 'bg-white border-slate-200 text-slate-500'
                }`}>
                    {isAi ? <Cpu className="w-5 h-5" /> : <User className="w-5 h-5" />}
                </div>

                {/* Message Content Bubble */}
                <div className="flex flex-col gap-2 min-w-0">
                    <div className={`premium-card p-5 !rounded-3xl shadow-sm ${
                        isAi 
                            ? 'bg-white border-slate-200' 
                            : 'bg-primary/5 border-primary/10 !rounded-tr-none'
                    }`}>
                        <div className="prose prose-slate max-w-none prose-sm text-slate-700 font-medium leading-relaxed">
                            {message.text ? message.text.split('\n').map((line, i) => {
                                // H3 header: ### Title
                                if (line.startsWith('### ')) {
                                    return <h3 key={i} className="text-sm font-black text-primary uppercase tracking-widest mt-4 mb-2">{line.replace('### ', '')}</h3>;
                                }
                                // H2 header: ## Title
                                if (line.startsWith('## ')) {
                                    return <h2 key={i} className="text-base font-black text-slate-800 mt-4 mb-2">{line.replace('## ', '')}</h2>;
                                }
                                // Bullet point: - item or * item
                                if (/^[-*•]\s/.test(line)) {
                                    const content = formatInline(line.replace(/^[-*•]\s/, ''));
                                    return <div key={i} className="flex gap-2 mb-1"><span className="text-primary font-black mt-0.5">•</span><span>{content}</span></div>;
                                }
                                // Numbered list: 1. item or **1.** item
                                const numMatch = line.match(/^\*{0,2}(\d+)\.\*{0,2}\s+(.*)/);
                                if (numMatch) {
                                    const content = formatInline(numMatch[2]);
                                    return <div key={i} className="flex gap-2 mb-1"><span className="text-primary font-black min-w-[20px]">{numMatch[1]}.</span><span>{content}</span></div>;
                                }
                                // Emoji bullet lines (📁 🔍 etc.)
                                if (/^[📁📊🔍⚡🏭🔢✅❌⚠️]/.test(line)) {
                                    return <div key={i} className="mb-1.5">{formatInline(line)}</div>;
                                }
                                // Empty line → spacer
                                if (!line.trim()) {
                                    return <div key={i} className="h-2" />;
                                }
                                // Default paragraph
                                return <p key={i} className="mb-1 last:mb-0">{formatInline(line)}</p>;
                            }) : (
                                <div className="flex items-center gap-2 py-1">
                                    <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                    <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: '200ms' }} />
                                    <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: '400ms' }} />
                                    <span className="text-[10px] font-bold text-slate-400 italic">Neural synthesis initializing...</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Sources / Citations */}
                    {isAi && message.sources && message.sources.length > 0 && (
                        <div className="flex flex-wrap gap-2 mt-2 pl-2">
                            <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest leading-none flex items-center h-full pt-1">
                                Sources:
                            </span>
                            {message.sources.map((src, idx) => (
                                <button 
                                    key={idx} 
                                    onClick={() => src.id && navigate(`/preview/${src.id}${src.query ? `?search=${encodeURIComponent(src.query)}` : ''}`)}
                                    className="flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-lg shadow-sm hover:border-primary/40 hover:bg-slate-50 transition-all group/src active:scale-95 cursor-pointer"
                                    title={`Open Neural Link: ${src.file}`}
                                >
                                    <div className="w-1.5 h-1.5 bg-primary rounded-full shadow-[0_0_5px_rgba(6,182,212,0.5)] group-hover/src:animate-pulse" />
                                    <span className="text-[9px] font-bold text-slate-600 truncate max-w-[150px]">{src.file}</span>
                                    <ExternalLink className="w-2 h-2 text-slate-300 group-hover/src:text-primary transition-colors" />
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Action Bar (Only for AI) */}
                    {isAi && (
                        <div className="flex items-center gap-2 pl-2 opacity-0 group-hover:opacity-100 transition-all">
                            <button 
                                onClick={handleCopy}
                                className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-primary transition-all rounded-lg"
                                title="Copy Response"
                            >
                                {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            </button>
                            <button className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-primary transition-all rounded-lg">
                                <ThumbsUp className="w-3 h-3" />
                            </button>
                            <button className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-red-500 transition-all rounded-lg">
                                <ThumbsDown className="w-3 h-3" />
                            </button>
                            <span className="text-[8px] font-black text-slate-400 uppercase tracking-widest ml-2">
                                Generated by Neural Core v2.0
                            </span>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ChatMessage;
