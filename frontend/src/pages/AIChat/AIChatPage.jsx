import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Brain, Shield, Zap, Search } from 'lucide-react';
import ChatSidebar from './components/ChatSidebar';
import ChatMessage from './components/ChatMessage';
import ChatInput from './components/ChatInput';
import { getApiUrl, NGROK_HEADERS } from '../../config/apiConfig';

const AIChatPage = () => {
    const [messages, setMessages] = useState([]);
    const [conversations, setConversations] = useState([]);
    const [activeId, setActiveId] = useState(null);
    const [isLoading, setIsLoading] = useState(false);
    const scrollRef = useRef(null);
    const abortControllerRef = useRef(null);

    // Scroll to bottom on message update
    useEffect(() => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    }, [messages]);

    const handleSend = async (text) => {
        if (!text.trim()) return;
        
        const userMsg = { role: 'user', text, timestamp: new Date().toISOString() };
        setMessages(prev => [...prev, userMsg]);
        setIsLoading(true);

        let aiMsgId = Date.now().toString() + "-ai";
        let aiMsg = { 
            role: 'ai', 
            id: aiMsgId,
            text: '', 
            sources: [],
            timestamp: new Date().toISOString() 
        };
        setMessages(prev => [...prev, aiMsg]);

        const MAX_RETRIES = 3;

        const attemptConnection = async (retryCount = 0) => {
            const controller = new AbortController();
            abortControllerRef.current = controller;

            if (retryCount > 0) {
                setMessages(prev => prev.map(m => 
                    m.id === aiMsgId ? { ...m, text: `⚠️ Connection dropped. Re-establishing Neural Link (Attempt ${retryCount}/${MAX_RETRIES})...\n\n`, isError: false } : m
                ));
            }

            try {
                const response = await fetch(getApiUrl('/api/chat'), { 
                    method: 'POST',
                    headers: { 
                        'Content-Type': 'application/json',
                        'Accept': 'text/event-stream',
                        ...NGROK_HEADERS 
                    },
                    body: JSON.stringify({ 
                        query: text,
                        history: messages.slice(-10) 
                    }),
                    signal: controller.signal
                });

                if (!response.ok) throw new Error('Neural Link Status Error');
                
                const reader = response.body.getReader();
                const decoder = new TextDecoder();
                
                // Clear the 'Attempting...' text if this is a retry
                if (retryCount > 0) {
                    setMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, text: '' } : m));
                }

                let buffer = '';
                let receivedDoneBlock = false;

                while (true) {
                    const { done, value } = await reader.read();
                    if (done) {
                        console.log('[CHAT_STREAM] Reader reported done.');
                        break;
                    }

                    buffer += decoder.decode(value, { stream: true });
                    const lines = buffer.split('\n');
                    buffer = lines.pop(); // Keep partial line

                    for (const line of lines) {
                        if (!line.trim().startsWith('data: ')) continue;
                        try {
                            const data = JSON.parse(line.replace('data: ', ''));
                            console.log('[CHAT_STREAM] Parsed line type:', data.type);
                            
                            if (data.type === 'metadata') {
                                setMessages(prev => prev.map(m => 
                                    m.id === aiMsgId ? { ...m, sources: data.sources } : m
                                ));
                            } else if (data.type === 'content') {
                                setMessages(prev => prev.map(m => 
                                    m.id === aiMsgId ? { ...m, text: m.text + data.text } : m
                                ));
                            } else if (data.type === 'error') {
                                setMessages(prev => prev.map(m => 
                                    m.id === aiMsgId ? { ...m, text: m.text + "\n\n⚠️ " + data.text, isError: true } : m
                                ));
                            } else if (data.type === 'done') {
                                receivedDoneBlock = true;
                                console.log('[CHAT_STREAM] Done block registered!');
                            }
                        } catch (e) {
                            console.warn('[SSE_PARSE_WARN] Failed to parse SSE line:', line);
                        }
                    }
                }

                console.log('[CHAT_STREAM] Loop exited. Buffer left:', buffer, 'receivedDoneBlock:', receivedDoneBlock);

                // Process remaining buffer just in case
                if (buffer.trim().startsWith('data: ')) {
                    try {
                        const data = JSON.parse(buffer.replace('data: ', ''));
                        if (data.type === 'done') receivedDoneBlock = true;
                        console.log('[CHAT_STREAM] Processed final buffer type:', data.type);
                    } catch(e) {}
                }

                // If stream ended but we never got the "done" block, it means connection dropped mid-generation
                if (!receivedDoneBlock) {
                    console.log('[CHAT_STREAM] Throwing error because !receivedDoneBlock');
                    throw new Error('Stream Connection Severed Mid-Generation');
                }

                // Sync with history/conversations after successful stream completes
                setMessages(currentMessages => {
                    const finalAiMsg = currentMessages.find(m => m.id === aiMsgId);
                    if (!finalAiMsg) return currentMessages;

                    if (messages.length === 0) {
                        const newId = Date.now().toString();
                        const newChat = {
                            id: newId,
                            title: text.substring(0, 30) + (text.length > 30 ? '...' : ''),
                            date: new Date().toLocaleDateString(),
                            messages: [userMsg, finalAiMsg]
                        };
                        setConversations(prev => [newChat, ...prev]);
                        setActiveId(newId);
                    } else if (activeId) {
                        setConversations(prev => prev.map(c => 
                            c.id === activeId ? { ...c, messages: [...c.messages, userMsg, finalAiMsg] } : c
                        ));
                    }
                    return currentMessages;
                });

            } catch (error) {
                console.log('[CHAT_STREAM] Error caught in attemptConnection:', error.message);
                if (error.name === 'AbortError') {
                    console.log('[CHAT_STREAM] Aborted by user');
                } else if (retryCount < MAX_RETRIES) {
                    console.warn(`[CHAT_STREAM] Connection severed. Retrying... (${retryCount + 1}/${MAX_RETRIES})`);
                    await new Promise(res => setTimeout(res, 2000)); // wait 2s before retry
                    await attemptConnection(retryCount + 1);
                } else {
                    console.error('[CHAT_ERROR]', error);
                    setMessages(prev => prev.map(m => 
                        m.id === aiMsgId ? { ...m, text: m.text + "\n\n⚠️ Neural Link Data Loss: Maximum retry limit reached. The processing core repeatedly severed the connection.", isError: true } : m
                    ));
                }
            } finally {
                if (retryCount === 0) {
                    setIsLoading(false);
                    abortControllerRef.current = null;
                }
            }
        };

        await attemptConnection(0);
    };

    const handleStop = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
    };

    const handleNewChat = () => {
        setMessages([]);
        setActiveId(null);
    };

    const handleSelectChat = (id) => {
        const chat = conversations.find(c => c.id === id);
        if (chat) {
            setMessages(chat.messages);
            setActiveId(id);
        }
    };

    const handleDeleteChat = (id) => {
        setConversations(prev => prev.filter(c => c.id !== id));
        if (activeId === id) {
            handleNewChat();
        }
    };

    return (
        <div className="flex h-[calc(100vh-140px)] animate-page-in overflow-hidden border border-slate-200 rounded-[2.5rem] bg-white m-4 shadow-sm">
            {/* Left Sidebar */}
            <ChatSidebar 
                conversations={conversations} 
                activeId={activeId}
                onSelect={handleSelectChat}
                onNewChat={handleNewChat}
                onDeleteChat={handleDeleteChat}
            />

            {/* Main Chat Area */}
            <div className="flex-1 flex flex-col min-w-0 bg-slate-50 relative">
                {/* Header Decoration */}
                <div className="absolute top-0 left-0 right-0 h-32 bg-gradient-to-b from-primary/5 to-transparent pointer-events-none" />
                
                <div className="flex-1 overflow-y-auto px-4 py-8 custom-scrollbar" ref={scrollRef}>
                    <div className="max-w-4xl mx-auto w-full">
                        {messages.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center pt-20 text-center animate-scale-in">
                                <div className="w-20 h-20 bg-primary/10 border border-primary/20 rounded-3xl flex items-center justify-center mb-6 shadow-sm">
                                    <Brain className="w-10 h-10 text-primary animate-pulse" />
                                </div>
                                <h2 className="text-3xl font-extrabold text-slate-800 tracking-tighter mb-4 uppercase italic">Vitech Neural Interface</h2>
                                <p className="text-slate-600 text-sm max-w-md font-medium tracking-wide leading-relaxed">
                                    Direct link established to the <strong>RAG Analysis Engine</strong>. 
                                    Query document resources using natural language processing.
                                </p>
                                
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-12 w-full max-w-3xl px-4">
                                    {[
                                        { icon: Zap, label: 'Fast Recall', text: 'Instant access to indexed technical blueprints.' },
                                        { icon: Shield, label: 'Secure Core', text: 'Private processing within the decentralized hub.' },
                                        { icon: Sparkles, label: 'AI Insights', text: 'Deep semantic mapping of resource relations.' }
                                    ].map((feat, i) => (
                                        <div key={i} className="p-4 bg-white border border-slate-200 shadow-sm rounded-2xl text-left hover:border-primary/40 hover:bg-slate-50 transition-all group cursor-default">
                                            <feat.icon className="w-5 h-5 text-primary mb-3 group-hover:scale-110 transition-transform" />
                                            <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest mb-1">{feat.label}</h4>
                                            <p className="text-[10px] text-slate-600 font-bold leading-normal">{feat.text}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            messages.map((msg, idx) => (
                                <ChatMessage key={idx} message={msg} />
                            ))
                        )}
                        
                        {isLoading && (
                            <div className="flex justify-start mb-8 animate-pulse">
                                <div className="w-10 h-10 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                                    <Brain className="w-5 h-5" />
                                </div>
                                <div className="ml-4 flex items-center">
                                    <div className="flex gap-1.5 px-4 py-2 bg-white border border-slate-200 shadow-sm rounded-full">
                                        <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                        <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: '200ms' }} />
                                        <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: '400ms' }} />
                                    </div>
                                    <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest ml-3">Neural Processing...</span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Bottom Input Area */}
                <div className="bg-gradient-to-t from-slate-50/90 to-transparent pt-10 px-4">
                    <ChatInput onSend={handleSend} isLoading={isLoading} onStop={handleStop} />
                </div>
            </div>
        </div>
    );
};

export default AIChatPage;
