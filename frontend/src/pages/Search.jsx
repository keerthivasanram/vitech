import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Search, Filter, FileText, ChevronRight, Hash, Calendar, Layers, ExternalLink, X, Eye, Download, Maximize2, Clock, Building2, FileType, LayoutGrid, Brain, Sparkles, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig'

const INDUSTRIAL_CATEGORIES = [
    'PAINT BOOTH', 'HOT AIR OVEN', 'POWDER COATING BOOTH', 'POWDER RECOVERY SYSTEM',
    'PRETREATMENT', 'SCRUBBER', 'OVER HEAD CONVEYOR', 'AIR SUPPLY UNIT', 'ASU',
    'DUST COLLECTOR', 'HAG BOX', 'COMBUSTION CHAMBER', 'FUME EXTRACTION SYSTEM',
    'MATERIAL HANDLING SYSTEM', 'HOIST', 'CRANE', 'TROLLEY', 'FILTER PRESS', 'GRATINGS'
];

const SUB_TYPES = [
    'Side Draft', 'Cross Draft', 'Down Draft', 'Conveyorised', 'Camel Back', 'Batch',
    'Spray type', 'Dip type', 'WET TYPE', 'DRY TYPE', 'Activated Carbon'
];

const SearchResult = ({ id, name, path, date, client, project, tags, machine_category, power_hp, technical_model, chunk_text, score, query, onPreview }) => {
    const ext = name.split('.').pop().toLowerCase();
    let typeStyles = 'text-slate-500 border-slate-200 bg-slate-50';
    if (['pdf'].includes(ext)) typeStyles = 'text-red-500 border-red-500/20 bg-red-50';
    else if (['docx', 'doc'].includes(ext)) typeStyles = 'text-blue-500 border-blue-500/20 bg-blue-50';
    else if (['xlsx', 'xls', 'csv'].includes(ext)) typeStyles = 'text-emerald-500 border-emerald-500/20 bg-emerald-50';
    else if (['txt'].includes(ext)) typeStyles = 'text-amber-500 border-amber-500/20 bg-amber-50';
    else if (['pptx', 'ppt'].includes(ext)) typeStyles = 'text-orange-500 border-orange-500/20 bg-orange-50';
    else if (['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'tiff', 'tif', 'svg'].includes(ext)) typeStyles = 'text-purple-500 border-purple-500/20 bg-purple-50';
    else if (['dwg', 'dxf', 'step', 'stp', 'iges', 'igs', 'stl', 'obj'].includes(ext)) typeStyles = 'text-orange-500 border-orange-500/20 bg-orange-50';

    const renderHighlightedText = (text, queryStr) => {
        if (!queryStr || !text) return text;
        const terms = queryStr.trim().split(/\s+/).map(t => t.replace(/[^a-zA-Z0-9]/g, '')).filter(t => t.length > 2);
        if (terms.length === 0) return text;
        const regex = new RegExp(`(${terms.join('|')})`, 'gi');
        const parts = text.split(regex);
        return parts.map((part, i) =>
            regex.test(part) ? (
                <span key={i} className="bg-amber-200 text-amber-900 font-bold px-1 rounded mx-0.5">{part}</span>
            ) : part
        );
    };

    const renderScoreIndicator = (s) => {
        if (!s) return null;
        let color = 'bg-slate-300';
        if (s >= 150) color = 'bg-emerald-500';
        else if (s >= 80) color = 'bg-amber-500';
        
        return (
            <div className="flex flex-col items-center gap-1.5" title={`Score: ${s}`}>
                <div className="h-1.5 w-8 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full ${color}`} style={{ width: `${Math.min(100, (s / 200) * 100)}%` }} />
                </div>
                <span className={`text-[7px] font-black uppercase text-slate-400 tracking-widest`}>Score</span>
            </div>
        );
    };

    return (
        <div
            className="premium-card p-4 flex items-center gap-4 hover:border-primary/30 group mb-2 animate-page-in cursor-pointer w-full h-[92px] overflow-visible"
            onClick={(e) => { e.preventDefault(); e.stopPropagation(); onPreview(); }}
        >
            <div className="flex items-center gap-4 min-w-0 flex-1 h-full">
                <div className="w-12 h-12 bg-primary/10 flex-shrink-0 flex items-center justify-center border border-primary/20 group-hover:bg-primary/20 transition-all rounded-xl">
                    <FileText className="w-5 h-5 text-primary" />
                </div>
                <div className="min-w-0 flex-1 flex flex-col justify-center">
                    <div className="flex items-center gap-2 mb-1 overflow-hidden">
                        <h3 className="text-sm font-black text-slate-900 group-hover:text-primary transition-colors uppercase tracking-tight truncate flex-1">{name}</h3>
                        <span className={`text-[8px] font-black px-2 py-0.5 tracking-tighter uppercase rounded-md border whitespace-nowrap flex-shrink-0 ${typeStyles}`}>
                            {ext}
                        </span>
                        <span className="text-[9px] font-black bg-primary/10 text-primary px-2 py-0.5 tracking-tighter uppercase rounded-full border border-primary/20 whitespace-nowrap flex-shrink-0 hidden sm:inline-block">
                            {client}
                        </span>
                    </div>
                    {chunk_text && (
                        <p className="text-[10px] text-slate-400 font-medium italic truncate border-l border-primary/30 pl-2 leading-none mb-1">
                            "{renderHighlightedText(chunk_text, query)}"
                        </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 sm:gap-4 overflow-hidden h-[18px]">
                        <div className="flex items-center gap-1.5 text-[9px] text-slate-500 font-bold uppercase tracking-widest leading-none flex-shrink-0">
                            <Calendar className="w-2.5 h-2.5 text-primary" />
                            {date}
                        </div>
                        <div className="flex items-center gap-1.5 text-[9px] text-slate-500 font-bold uppercase tracking-widest leading-none flex-shrink-0">
                            <Building2 className="w-2.5 h-2.5 text-primary" />
                            {project}
                        </div>
                        {machine_category && machine_category !== 'General Equipment' && (
                            <div className="flex items-center gap-1.5 text-[9px] text-primary font-bold uppercase tracking-widest leading-none bg-primary/5 px-2 py-0.5 rounded border border-primary/10 flex-shrink-0">
                                <Sparkles className="w-2.5 h-2.5" />
                                {machine_category}
                            </div>
                        )}
                        {power_hp && (
                            <div className="flex items-center gap-1.5 text-[9px] text-secondary font-black uppercase tracking-widest leading-none bg-secondary/5 px-2 py-0.5 rounded border border-secondary/20 flex-shrink-0">
                                {power_hp} HP
                            </div>
                        )}
                        {technical_model && (
                            <div className="flex items-center gap-1.5 text-[9px] text-slate-500 font-bold uppercase tracking-widest leading-none bg-slate-100 px-2 py-0.5 rounded border border-slate-200 flex-shrink-0">
                                {technical_model}
                            </div>
                        )}
                    </div>
                </div>
            </div>
            <div className="flex-shrink-0 flex items-center justify-end border-l border-slate-200 pl-4 ml-auto h-full gap-4">
                {renderScoreIndicator(score)}
                <div className="flex flex-col items-center gap-1">
                    <div className="w-8 h-8 flex items-center justify-center bg-slate-50 border border-slate-200 group-hover:border-primary/50 transition-all rounded-lg shadow-sm">
                        <Eye className="w-3.5 h-3.5 text-slate-600 group-hover:text-primary transition-colors" />
                    </div>
                    <span className="text-[7px] font-black text-slate-500 uppercase tracking-widest group-hover:text-primary transition-colors">Neural</span>
                </div>
            </div>
        </div>
    );
};

const PreviewModal = ({ doc, onClose }) => {
    const fileExt = doc.name.split('.').pop().toLowerCase();
    const isImage = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg'].includes(fileExt);
    const isCad = ['dwg', 'dxf', 'step', 'stp', 'iges', 'igs', 'stl', 'obj'].includes(fileExt);
    const isRenderable = ['pdf', 'txt', 'docx', 'xlsx', 'pptx', 'ppt'].includes(fileExt) || isImage;
    const [viewMode, setViewMode] = useState((isRenderable || isCad) ? 'original' : 'neural');

    useEffect(() => {
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = '';
        };
    }, []);
    
    if (!doc) return null;
    const fileUrl = getApiUrl(`/api/upload/preview?path=${encodeURIComponent(doc.path)}`);

    return createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-[20px] bg-black/80 backdrop-blur-sm animate-fade-in" style={{ padding: '20px' }}>
            <div className="absolute inset-0 cursor-pointer" onClick={(e) => { e.stopPropagation(); onClose(); }} />
            <div className="relative w-full h-full max-w-[1920px] bg-slate-100 sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-scale-in">
                {/* Header Slimmed Down */}
                <div className="flex items-center justify-between px-3 py-2 sm:px-4 sm:py-3 bg-white border-b border-slate-200 shadow-sm z-20 flex-shrink-0">
                    <div className="flex items-center gap-3 overflow-hidden">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20 flex-shrink-0">
                            <FileText className="w-4 h-4 text-primary" />
                        </div>
                        <div className="flex flex-col min-w-0">
                            <h2 className="text-sm font-bold text-slate-800 tracking-tight truncate">{doc.name}</h2>
                            <div className="flex items-center gap-3 mt-0.5">
                                <button onClick={() => setViewMode('original')}
                                    className={`text-[10px] font-bold uppercase tracking-wider ${viewMode === 'original' ? 'text-primary' : 'text-slate-400 hover:text-slate-600'} transition-all`}>
                                    Original
                                </button>
                                <span className="text-slate-300 text-[10px]">|</span>
                                <button onClick={() => setViewMode('neural')}
                                    className={`text-[10px] font-bold uppercase tracking-wider ${viewMode === 'neural' ? 'text-primary' : 'text-slate-400 hover:text-slate-600'} transition-all`}>
                                    Extracted Text
                                </button>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                        <button onClick={() => window.open(fileUrl, '_blank')}
                            className="p-2 text-slate-500 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors"
                            title="Open in new tab">
                            <ExternalLink className="w-5 h-5" />
                        </button>
                        <button onClick={onClose}
                            className="p-2 text-slate-500 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                            title="Close preview">
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* PDF/Content Area maximized */}
                <div className="flex-1 w-full bg-slate-200 relative overflow-hidden flex flex-col">
                    {viewMode === 'original' ? (
                        isRenderable ? (
                            isImage ? (
                                <div className="flex-1 w-full h-full flex flex-col items-center justify-center bg-slate-900/5 p-4 sm:p-12">
                                    <div className="w-full h-full flex items-center justify-center p-4 bg-white border border-slate-200 rounded-3xl shadow-xl overflow-hidden relative group">
                                        <div className="absolute inset-0 bg-slate-900/0 p-4 opacity-0 group-hover:opacity-100 transition-opacity flex items-start justify-end">
                                            <a href={fileUrl} download={doc.name} className="p-3 bg-white/90 backdrop-blur text-slate-800 rounded-xl shadow-lg border border-slate-200 hover:text-primary transition-colors z-20 flex items-center gap-2 text-xs font-bold uppercase tracking-widest">
                                                <Download className="w-4 h-4" /> Download
                                            </a>
                                        </div>
                                        <img src={fileUrl} alt={doc.name} className="max-w-full max-h-full object-contain rounded-xl transition-transform duration-500 group-hover:scale-[1.01]" />
                                    </div>
                                </div>
                            ) : (
                                <div className="flex-1 w-full relative">
                                    <iframe src={`${fileUrl}#toolbar=0`} className="w-full h-full border-none bg-slate-200" title="Document Preview" />
                                    {['docx', 'xlsx', 'pptx', 'ppt'].includes(fileExt) && (
                                        <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-50/80 backdrop-blur-sm z-20 transition-all opacity-0 hover:opacity-100 p-4">
                                            <div className="p-8 bg-white border border-slate-200 shadow-xl rounded-2xl flex flex-col items-center text-center max-w-sm">
                                                <ExternalLink className="w-10 h-10 text-primary mb-4" />
                                                <h3 className="text-base font-bold text-slate-800 mb-2">Native Preview Recommended</h3>
                                                <p className="text-xs text-slate-500 mb-6">
                                                    Office documents display best when downloaded or opened in a native viewer.
                                                </p>
                                                <a 
                                                    href={fileUrl}
                                                    download={doc.name}
                                                    className="w-full py-3 flex justify-center items-center gap-2 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary-hover shadow-md transition-all"
                                                >
                                                    <Download className="w-4 h-4" /> Download File
                                                </a>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )
                        ) : (
                            isCad ? (
                                <div className="flex-1 w-full h-full flex flex-col items-center justify-center bg-slate-50 p-6 text-center">
                                    <div className="w-20 h-20 sm:w-24 sm:h-24 bg-orange-100 rounded-3xl flex items-center justify-center mb-6 shadow-inner border border-orange-200">
                                        <Layers className="w-10 h-10 sm:w-12 sm:h-12 text-orange-500" />
                                    </div>
                                    <h3 className="text-xl sm:text-2xl font-black text-slate-800 mb-3 tracking-tight uppercase px-4 break-words">{doc.name}</h3>
                                    <div className="flex items-center gap-3 mb-6 bg-white px-4 py-2 rounded-full border border-slate-200 shadow-sm">
                                        <span className="text-[10px] font-black text-orange-500 uppercase tracking-widest">{fileExt} FORMAT</span>
                                        <div className="w-1 h-1 rounded-full bg-slate-300" />
                                        <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">{doc.client || 'Unknown Client'}</span>
                                    </div>
                                    <p className="text-xs sm:text-sm font-medium text-slate-500 mb-10 max-w-md leading-relaxed px-4">
                                        Proprietary CAD files cannot be visualized fully within the browser. Please download the file to examine its technical contents natively.
                                    </p>
                                    <div className="flex flex-col sm:flex-row items-center gap-4 w-full sm:w-auto px-4">
                                        <a href={fileUrl} download={doc.name} className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 bg-orange-500 text-white text-[10px] sm:text-xs font-black uppercase tracking-widest rounded-2xl shadow-[0_8px_20px_rgba(249,115,22,0.3)] hover:-translate-y-1 hover:shadow-[0_12px_25px_rgba(249,115,22,0.4)] transition-all">
                                            <Download className="w-5 h-5" />
                                            Download Asset
                                        </a>
                                        <button onClick={() => setViewMode('neural')} className="w-full sm:w-auto px-8 py-4 bg-white border border-slate-200 text-slate-600 text-[10px] sm:text-xs font-black uppercase tracking-widest rounded-2xl shadow-sm hover:border-orange-500 hover:text-orange-500 transition-colors">
                                            View Metadata
                                        </button>
                                    </div>
                                </div>
                            ) : (
                            <div className="flex-1 w-full flex flex-col items-center justify-center p-6 text-center bg-slate-50">
                                <Sparkles className="w-12 h-12 text-primary animate-pulse mb-4" />
                                <h3 className="text-lg font-bold text-slate-800 mb-2">Preview Unavailable</h3>
                                <p className="text-xs text-slate-500 max-w-md mb-6">
                                    The format .{fileExt.toUpperCase()} cannot be rendered natively. Try extracting text or opening directly.
                                </p>
                                <div className="flex gap-4">
                                    <button onClick={() => setViewMode('neural')}
                                        className="px-6 py-3 bg-primary text-white text-xs font-bold rounded-xl hover:bg-primary-hover">
                                        View Extracted Text
                                    </button>
                                    <button onClick={() => window.open(fileUrl, '_blank')}
                                        className="px-6 py-3 bg-white border border-slate-200 text-slate-600 text-xs font-bold rounded-xl hover:bg-slate-50">
                                        Open File
                                    </button>
                                </div>
                            </div>
                        )
                        )
                    ) : (
                        <div className="flex-1 w-full bg-slate-50 overflow-y-auto custom-scrollbar flex justify-center p-4 sm:p-8">
                            <div className="w-full max-w-3xl bg-white border border-slate-200 p-6 md:p-10 rounded-2xl shadow-sm h-fit min-h-full">
                                <div className="text-slate-700 font-medium leading-relaxed whitespace-pre-wrap font-mono text-sm break-words">
                                    {doc.extractedText || "No extracted text available for this file."}
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    );
};

const SearchPage = () => {
    const navigate = useNavigate()
    const [query, setQuery] = useState('')
    const [filteredDocs, setFilteredDocs] = useState([])
    const [selectedDoc, setSelectedDoc] = useState(null)
    const [activeFilter, setActiveFilter] = useState('All')
    const [filterValue, setFilterValue] = useState('')
    const [fileTypeFilter, setFileTypeFilter] = useState('')
    const [detectedIntent, setDetectedIntent] = useState(null)
    const [page, setPage] = useState(0)
    const [isLoading, setIsLoading] = useState(false)
    const [hasNextPage, setHasNextPage] = useState(false)
    const [aiResult, setAiResult] = useState(null)
    const [ignoredIntents, setIgnoredIntents] = useState([])
    const [serviceStatus, setServiceStatus] = useState({ ai_search: true, vector_db: 'Connected' })
    const [history, setHistory] = useState([])
    const [showHistory, setShowHistory] = useState(false)
    const streamControllerRef = useRef(null)
    const searchControllerRef = useRef(null)

    useEffect(() => {
        const saved = localStorage.getItem('searchHistory');
        if (saved) {
            try { setHistory(JSON.parse(saved)); } catch (e) {}
        }
    }, []);

    const saveQueryToHistory = (q) => {
        if (!q || !q.trim() || q.trim().length < 3) return;
        const newHistory = [q.trim(), ...history.filter(h => h.toLowerCase() !== q.trim().toLowerCase())].slice(0, 10);
        setHistory(newHistory);
        localStorage.setItem('searchHistory', JSON.stringify(newHistory));
    };

    const clearSearch = () => {
        setQuery('')
        setActiveFilter('All')
        setFilterValue('')
        setFileTypeFilter('')
        setIgnoredIntents([])
        setPage(0)
    }

    const toggleIntent = (key) => {
        setIgnoredIntents(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
    }

    useEffect(() => {
        setPage(0) 
    }, [query, activeFilter, filterValue, fileTypeFilter, ignoredIntents])
    
    const streamAiInsights = async (searchQuery, contextDocs) => {
        if (streamControllerRef.current) {
            streamControllerRef.current.abort();
        }
        streamControllerRef.current = new AbortController();
        setAiResult("");
        
        try {
            const response = await fetch(getApiUrl('/api/chat'), { 
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...NGROK_HEADERS },
                body: JSON.stringify({ 
                    query: "Synthesize a professional summary answering this query based on the retrieved context: " + searchQuery,
                    history: []
                }),
                signal: streamControllerRef.current.signal
            });

            if (!response.ok) return;

            const reader = response.body.getReader();
            const decoder = new TextDecoder();

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;

                const chunk = decoder.decode(value, { stream: true });
                const lines = chunk.split('\n').filter(line => line.startsWith('data: '));

                for (const line of lines) {
                    try {
                        const data = JSON.parse(line.replace('data: ', ''));
                        if (data.type === 'content') {
                            setAiResult(prev => (prev || '') + data.text);
                        } else if (data.type === 'error') {
                            setAiResult(prev => (prev || '') + "\n\n⚠️ " + data.text);
                        }
                    } catch (e) {
                         // Ignore incomplete chunks
                    }
                }
            }
        } catch (error) {
            if (error.name !== 'AbortError') {
                console.error('[HUD_STREAM_ERROR]', error);
                setAiResult("⚠️ Secondary Neural link failed. Context synthesis unavailable.");
            }
        }
    };

    useEffect(() => {
        const fetchResults = async () => {
            const hasQuery = query.trim()
            const hasFilter = activeFilter !== 'All' && (filterValue.trim() || fileTypeFilter)

            if (!hasQuery && !hasFilter) {
                setFilteredDocs([])
                setDetectedIntent(null)
                return
            }

            setIsLoading(true)
            
            if (searchControllerRef.current) {
                searchControllerRef.current.abort();
            }
            searchControllerRef.current = new AbortController();

            try {
                const response = await fetch(getApiUrl('/api/semantic-search'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', ...NGROK_HEADERS },
                    signal: searchControllerRef.current.signal,
                    body: JSON.stringify({ 
                        query: query || '*', 
                        companyType: activeFilter === 'Company' ? filterValue : '',
                        project: activeFilter === 'Projects' ? filterValue : '',
                        fileType: activeFilter === 'File Type' ? fileTypeFilter : '',
                        ignoreIntents: ignoredIntents,
                        limit: 20,
                        offset: page * 20
                    })
                });
                const data = await response.json();
                
                // Filter out ignored intents from the local display
                if (data.intent) {
                    const filteredIntent = { ...data.intent };
                    ignoredIntents.forEach(key => {
                        if (key === 'dimensions' || key === 'hasDimensionFormat') {
                             delete filteredIntent.dimensions;
                             delete filteredIntent.hasDimensionFormat;
                        } else {
                             delete filteredIntent[key];
                        }
                    });
                    setDetectedIntent(filteredIntent);
                }

                if (data.service_status) setServiceStatus(data.service_status);
                
                const searchResults = (data.results || []).map((match, idx) => ({
                    id: match.id || `match-${idx}-${page}`,
                    name: match.name,
                    path: match.path,
                    date: match.date || 'Recent',
                    client: match.client || 'Unknown',
                    project: match.project || 'General',
                    tags: match.tags || ['Verified'],
                    machine_category: match.machine_category,
                    power_hp: match.power_hp,
                    technical_model: match.technical_model,
                    chunk_text: match.chunk_text || '',
                    debug_info: match.debug_info,
                    score: match.score
                }));
                setFilteredDocs(searchResults)
                setHasNextPage(searchResults.length === 20)
                
                // Initialize Stream for AI HUD if results are significant (> 3 hits)
                if (query.trim().length > 3 && searchResults.length > 3) {
                    streamAiInsights(query, searchResults);
                } else {
                    setAiResult(null);
                }
                setIsLoading(false);
            } catch (err) {
                if (err.name !== 'AbortError') {
                    console.error('Search error:', err);
                    setIsLoading(false);
                }
            }
        }
        const timer = setTimeout(fetchResults, 500)
        return () => clearTimeout(timer)
    }, [query, activeFilter, filterValue, fileTypeFilter, page, ignoredIntents])

    return (
        <div className="min-h-screen animate-page-in relative overflow-x-hidden w-full max-w-[100vw] box-border">
            {/* Background Glow */}
            <div className="fixed inset-0 bg-gradient-to-bottom from-[#f8fafc] to-[#eef2f7] -z-10" />
            <div className="absolute top-[10%] left-1/2 -translate-x-1/2 w-[150%] max-w-4xl h-96 bg-primary/10 blur-[120px] rounded-full -z-10 pointer-events-none" />

            <div className="max-w-[1200px] w-full mx-auto pt-10 px-4 md:px-8 box-border">
                {/* Header Section */}
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 relative overflow-hidden">
                    <div className="flex flex-col relative w-full">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-1 border-t-4 border-primary rounded-full" />
                            <span className="text-[11px] font-black text-primary uppercase tracking-[0.4em]">Resource Intelligence</span>
                        </div>
                        <h1 className="text-4xl md:text-5xl font-black text-slate-900 tracking-tighter mb-4 break-words">Global Document Search</h1>
                        <p className="text-slate-500 text-sm md:text-lg font-medium opacity-80 w-full max-w-2xl overflow-hidden text-clip">
                            Target documents by keyword, company, or project metadata in our central high-speed node.
                        </p>
                    </div>
                    <div className="flex-shrink-0 px-4 md:px-6 py-4 rounded-3xl border flex items-center gap-4 transition-all bg-emerald-50 border-emerald-100 text-emerald-600">
                        <div className="relative">
                            <Brain className="w-6 h-6 animate-pulse" />
                            <div className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full border-2 border-white bg-emerald-500" />
                        </div>
                        <div>
                            <p className="text-[10px] font-black uppercase tracking-widest leading-none mb-1">AI Search Core</p>
                            <p className="text-[9px] font-bold uppercase tracking-tight opacity-70 leading-none">Operational & Precise</p>
                        </div>
                    </div>
                </div>

                {/* Hero Search Section */}
                <div className="relative mb-16 max-w-full overflow-visible w-full">
                    {/* Responsive Search container to avoid overflow */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4 group/search w-full">
                        <div className="relative flex-1 w-full box-border">
                            <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-6 h-6 text-slate-400 group-focus-within/search:text-primary transition-all duration-300" />
                            <input
                                type="text"
                                placeholder="Search for 'Paint Booth 3 HP' or Project/Client..."
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                onFocus={() => setShowHistory(true)}
                                onBlur={() => setTimeout(() => setShowHistory(false), 200)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') saveQueryToHistory(query);
                                }}
                                className="w-full h-16 bg-white/70 backdrop-blur-xl border border-slate-200 py-2 pl-16 pr-12 text-slate-900 shadow-[0_10px_30px_rgba(0,0,0,0.06)] outline-none focus:border-primary focus:ring-4 focus:ring-primary/15 transition-all duration-300 font-bold tracking-tight text-base sm:text-lg rounded-2xl placeholder:text-slate-500 box-border overflow-hidden"
                            />
                            {showHistory && history.length > 0 && (
                                <div className="absolute top-full mt-2 left-0 right-0 bg-white/95 backdrop-blur-xl border border-slate-200 rounded-2xl shadow-xl z-50 overflow-hidden animate-scale-in max-w-full">
                                    <div className="px-5 py-3 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Clock className="w-3.5 h-3.5 text-primary" />
                                            <span className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Recent Searches</span>
                                        </div>
                                        <button 
                                            onMouseDown={(e) => {
                                                e.preventDefault();
                                                setHistory([]);
                                                localStorage.removeItem('searchHistory');
                                                setShowHistory(false);
                                            }}
                                            className="text-[9px] font-bold text-slate-400 hover:text-red-500 uppercase transition-colors"
                                        >
                                            Clear History
                                        </button>
                                    </div>
                                    <div className="py-2 max-h-64 overflow-y-auto custom-scrollbar">
                                        {history.map((h, i) => (
                                            <button
                                                key={i}
                                                onMouseDown={(e) => {
                                                    e.preventDefault();
                                                    setQuery(h);
                                                    saveQueryToHistory(h);
                                                    setShowHistory(false);
                                                }}
                                                className="w-full text-left px-5 py-3 flex items-center justify-between hover:bg-slate-50 transition-colors group"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <Search className="w-4 h-4 text-slate-300 group-hover:text-primary transition-colors" />
                                                    <span className="text-sm font-bold text-slate-700 group-hover:text-slate-900 truncate">{h}</span>
                                                </div>
                                                <ChevronRight className="w-4 h-4 text-slate-200 group-hover:text-primary opacity-0 group-hover:opacity-100 transition-all flex-shrink-0" />
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {query && (
                                <button onClick={() => setQuery('')} className="absolute right-4 top-1/2 -translate-y-1/2 p-2 hover:bg-slate-100 rounded-lg transition-colors flex-shrink-0">
                                    <X className="w-5 h-5 text-slate-400" />
                                </button>
                            )}
                        </div>
                        <button onClick={clearSearch} className="w-full sm:w-auto px-6 h-16 bg-white border border-slate-200 text-slate-500 hover:text-red-500 hover:border-red-200 text-[10px] font-black uppercase tracking-widest rounded-2xl transition-all shadow-sm flex items-center justify-center gap-2 group flex-shrink-0">
                            <Trash2 className="w-4 h-4 group-hover:rotate-12 transition-transform" />
                            Clear
                        </button>
                    </div>

                    {/* Detected Intent Feedback */}
                    {detectedIntent && (detectedIntent.category || detectedIntent.hp || detectedIntent.year || detectedIntent.model || detectedIntent.dimensions || detectedIntent.hasDimensionFormat) && (
                        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 mt-6 animate-scale-in px-2 w-full flex-wrap">
                             <div className="flex items-center gap-2 px-3 py-2 bg-primary/5 border border-primary/20 rounded-xl shadow-sm mb-2 sm:mb-0">
                                <Sparkles className="w-3.5 h-3.5 text-primary animate-pulse" />
                                <span className="text-[10px] font-black text-primary uppercase tracking-[0.2em] whitespace-nowrap">Smart Parameters:</span>
                             </div>
                             <div className="flex flex-wrap gap-2">
                                {detectedIntent.category && (
                                    <button onClick={() => toggleIntent('category')} className="group flex items-center gap-2 px-3 py-1.5 bg-slate-900 text-white text-[9px] font-black uppercase tracking-widest rounded-lg shadow-md border border-slate-800 transition-all hover:scale-105 active:scale-95">
                                        {detectedIntent.category}
                                        <X className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                                    </button>
                                )}
                                {detectedIntent.hp && (
                                    <button onClick={() => toggleIntent('hp')} className="group flex items-center gap-2 px-3 py-1.5 bg-secondary text-white text-[9px] font-black uppercase tracking-widest rounded-lg shadow-md border border-secondary transition-all hover:scale-105 active:scale-95">
                                        {detectedIntent.hp} HP
                                        <X className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                                    </button>
                                )}
                                {detectedIntent.model && (
                                    <button onClick={() => toggleIntent('model')} className="group flex items-center gap-2 px-3 py-1.5 bg-white text-slate-600 text-[9px] font-black uppercase tracking-widest rounded-lg shadow-sm border border-slate-200 transition-all hover:scale-105 active:scale-95">
                                        {detectedIntent.model}
                                        <X className="w-3 h-3 opacity-50 flex-shrink-0 group-hover:opacity-100" />
                                    </button>
                                )}
                                {(detectedIntent.dimensions || detectedIntent.isDimensionSearch) && (
                                    <button onClick={() => toggleIntent('dimensions')} className="group flex items-center gap-2 px-3 py-1.5 bg-indigo-500 text-white text-[9px] font-black uppercase tracking-widest rounded-lg shadow-md border border-indigo-600 transition-all hover:scale-105 active:scale-95">
                                        {detectedIntent.dimensions ? (
                                            <div className="flex items-center gap-1.5">
                                                {detectedIntent.isFormulaDimSearch ? (
                                                    <span>DIMENSION-BASED FILTER</span>
                                                ) : (
                                                    <>
                                                        {detectedIntent.dimensions.L !== null && (
                                                            <span>L: {detectedIntent.dimensions.L}m</span>
                                                        )}
                                                        {detectedIntent.dimensions.W !== null && (
                                                            <span className="opacity-50">|</span>
                                                        )}
                                                        {detectedIntent.dimensions.W !== null && (
                                                            <span>W: {detectedIntent.dimensions.W}m</span>
                                                        )}
                                                        {detectedIntent.dimensions.H !== null && (
                                                            <span className="opacity-50">|</span>
                                                        )}
                                                        {detectedIntent.dimensions.H !== null && (
                                                            <span>H: {detectedIntent.dimensions.H}m</span>
                                                        )}
                                                    </>
                                                )}
                                            </div>
                                        ) : 'DIMENSION ANALYSIS ACTIVE'}
                                        <X className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                                    </button>
                                )}
                                {detectedIntent.year && (
                                    <button onClick={() => toggleIntent('year')} className="group flex items-center gap-2 px-3 py-1.5 bg-rose-500 text-white text-[9px] font-black uppercase tracking-widest rounded-lg shadow-md border border-rose-600 transition-all hover:scale-105 active:scale-95">
                                        {detectedIntent.year}
                                        <X className="w-3 h-3 opacity-50 group-hover:opacity-100" />
                                    </button>
                                )}
                             </div>
                        </div>
                    )}

                    {/* Filter Pills */}
                    <div className="flex items-center gap-2 sm:gap-4 mt-8 px-2 overflow-x-auto pb-4 scrollbar-hide max-w-full">
                        {[
                            { id: 'All', icon: LayoutGrid },
                            { id: 'Company', icon: Building2 },
                            { id: 'Projects', icon: Layers },
                            { id: 'File Type', icon: FileType }
                        ].map(filter => (
                            <button
                                key={filter.id}
                                onClick={() => {
                                    setActiveFilter(filter.id);
                                    setFilterValue('');
                                    setFileTypeFilter('');
                                }}
                                className={`flex flex-shrink-0 items-center gap-2 px-4 sm:px-6 py-2.5 sm:py-3 text-[10px] sm:text-[11px] font-black uppercase tracking-widest transition-all duration-300 rounded-full border shadow-sm hover:translate-y-[-2px] active:scale-95 ${
                                    activeFilter === filter.id
                                        ? 'bg-primary text-white border-primary shadow-[0_8px_20px_rgba(34,197,94,0.3)]'
                                        : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                }`}
                            >
                                <filter.icon className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${activeFilter === filter.id ? 'text-white' : 'text-slate-400'}`} />
                                {filter.id}
                            </button>
                        ))}
                    </div>

                    {/* Sub-Filters */}
                    {(activeFilter !== 'All') && (
                        <div className="mt-4 animate-scale-in w-full">
                            <div className="p-2 bg-white/50 backdrop-blur-sm border border-slate-200 rounded-2xl flex items-center gap-3 shadow-md max-w-full overflow-x-auto">
                                {(activeFilter === 'Company' || activeFilter === 'Projects') && (
                                    <div className="flex-1 relative min-w-[250px]">
                                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                        <input
                                            type="text"
                                            placeholder={`Type ${activeFilter} name to filter...`}
                                            value={filterValue}
                                            onChange={(e) => setFilterValue(e.target.value)}
                                            className="w-full bg-white border border-slate-200 py-3 pl-11 pr-4 rounded-xl text-sm font-bold tracking-tight text-slate-800 outline-none focus:border-primary focus:ring-4 focus:ring-primary/10 transition-all placeholder:text-slate-400 placeholder:font-medium shadow-inner"
                                        />
                                    </div>
                                )}
                                {activeFilter === 'File Type' && (
                                    <div className="flex gap-2 p-1 max-w-full">
                                        {[
                                            { label: 'PDF', ext: 'pdf', color: 'bg-red-500 shadow-red-500/20' },
                                            { label: 'DOCX', ext: 'docx', color: 'bg-blue-500 shadow-blue-500/20' },
                                            { label: 'XLSX', ext: 'xlsx', color: 'bg-emerald-500 shadow-emerald-500/20' },
                                            { label: 'TXT', ext: 'txt', color: 'bg-amber-500 shadow-amber-500/20' },
                                            { label: 'CAD', ext: 'cad', color: 'bg-orange-500 shadow-orange-500/20' },
                                            { label: 'IMAGES', ext: 'images', color: 'bg-purple-500 shadow-purple-500/20' }
                                        ].map(item => (
                                            <button
                                                key={item.label}
                                                onClick={() => setFileTypeFilter(item.ext)}
                                                className={`flex-shrink-0 flex items-center gap-2 px-4 sm:px-6 py-2.5 text-[9px] font-black uppercase tracking-widest transition-all duration-300 rounded-xl border ${fileTypeFilter === item.ext
                                                    ? 'bg-slate-900 text-white border-slate-900 shadow-lg'
                                                    : 'bg-white text-slate-500 border-slate-100 hover:border-slate-300'}`}
                                            >
                                                <div className={`w-2 h-2 rounded-full shadow-sm ${item.color}`} />
                                                {item.label}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Results Section */}
                <div className="space-y-6 w-full pb-20">
                    {/* Neural Insights HUD */}
                    {aiResult && !isLoading && (
                        <div className="animate-scale-in mb-8 w-full block">
                            <div className="glass-panel !rounded-[2rem] border-primary/20 bg-primary/5 p-4 sm:p-8 relative overflow-hidden group">
                                <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
                                    <Brain className="w-24 h-24 text-primary" />
                                </div>
                                <div className="flex flex-col sm:flex-row items-start gap-4 sm:gap-6 relative z-10">
                                    <div className="w-10 h-10 sm:w-12 sm:h-12 bg-primary rounded-xl flex-shrink-0 flex items-center justify-center shadow-[0_0_20px_rgba(34,197,94,0.4)]">
                                        <Sparkles className="w-5 h-5 sm:w-6 sm:h-6 text-white animate-pulse" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-center gap-3 mb-3">
                                            <span className="text-[9px] sm:text-[10px] font-black text-primary uppercase tracking-[0.3em] truncate">Neural Intelligence Core</span>
                                            <div className="h-px flex-1 bg-primary/10" />
                                        </div>
                                        <div className="text-slate-900 font-bold leading-relaxed text-xs sm:text-sm whitespace-pre-wrap break-words max-w-full">
                                            {aiResult.split('\n').map((line, i) => {
                                                if (line.startsWith('### ')) {
                                                    return <div key={i} className="text-[9px] sm:text-[10px] font-black text-primary uppercase tracking-widest mt-4 mb-2">{line.replace('### ', '')}</div>;
                                                }
                                                const formattedLine = line.split(/(\*\*.*?\*\*)/g).map((part, j) => {
                                                    if (part.startsWith('**') && part.endsWith('**')) {
                                                        return <strong key={j} className="font-extrabold text-slate-900">{part.slice(2, -2)}</strong>;
                                                    }
                                                    return part;
                                                });
                                                return <p key={i} className="mb-2 last:mb-0 break-words">{formattedLine}</p>;
                                            })}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex items-center justify-between px-2 pb-4 border-b border-slate-200/60 w-full">
                        <span className="text-[9px] sm:text-[11px] font-black text-slate-400 uppercase tracking-[0.3em]">
                            {isLoading ? 'Scanning Secure Registry...' : `${filteredDocs.length} Matches Identified`}
                        </span>
                    </div>

                    <div className="min-h-[400px] w-full">
                        {isLoading && filteredDocs.length === 0 ? (
                            <div className="py-20 md:py-32 flex flex-col items-center w-full">
                                <div className="w-12 h-12 md:w-16 md:h-16 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-6" />
                                <div className="text-[9px] md:text-[11px] font-black text-primary uppercase tracking-[0.4em] animate-pulse text-center px-4">Initializing Semantic Audit...</div>
                            </div>
                        ) : filteredDocs.length > 0 ? (
                            <div className="space-y-4 bg-white/40 p-4 md:p-6 rounded-[2rem] md:rounded-[2.5rem] border border-slate-200/50 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.05)] w-full overflow-hidden">
                                {filteredDocs.map((doc, idx) => (
                                    <SearchResult 
                                        key={doc.id || idx} 
                                        {...doc} 
                                        query={query} 
                                        onPreview={() => {
                                            const fileExt = doc.name.split('.').pop().toLowerCase();
                                            const isCad = ['dwg', 'dxf', 'step', 'stp', 'iges', 'igs', 'stl', 'obj'].includes(fileExt);
                                            if (isCad) {
                                                navigate(`/cad-preview/${doc.id}`);
                                            } else {
                                                setSelectedDoc(doc);
                                            }
                                        }} 
                                    />
                                ))}
                            </div>
                        ) : !isLoading && (query.trim() || activeFilter !== 'All') ? (
                            <div className="py-20 md:py-32 text-center border-2 border-dashed border-slate-200 rounded-[2rem] md:rounded-[3rem] bg-white/50 backdrop-blur-sm animate-fade-in mx-2">
                                <Search className="w-10 h-10 md:w-12 md:h-12 text-slate-300 mx-auto mb-4 md:mb-6 opacity-40" />
                                <h3 className="text-lg md:text-xl font-black text-slate-800 uppercase tracking-widest mb-2 px-4">Showing closest available matches</h3>
                                <p className="text-[9px] md:text-[10px] text-slate-500 uppercase font-black tracking-widest px-4">Adjust filters for broader scoring</p>
                            </div>
                        ) : (
                            <div className="py-24 md:py-40 text-center border border-slate-200 bg-white/80 backdrop-blur-lg rounded-[2.5rem] md:rounded-[3.5rem] shadow-[0_20px_50px_rgba(0,0,0,0.04)] animate-scale-in w-full mx-auto px-4 box-border">
                                <div className="w-20 h-20 md:w-24 md:h-24 bg-primary/5 mx-auto mb-8 md:mb-10 flex items-center justify-center rounded-full border border-primary/10 relative">
                                    <div className="absolute inset-0 bg-primary/20 blur-2xl rounded-full animate-pulse" />
                                    <Search className="w-8 h-8 md:w-10 md:h-10 text-primary relative z-10" />
                                </div>
                                <h3 className="text-2xl md:text-3xl font-black text-slate-900 uppercase tracking-tighter mb-4">Start your search</h3>
                                <p className="text-xs md:text-sm text-slate-500 font-bold uppercase tracking-widest max-w-sm mx-auto leading-relaxed opacity-70">
                                    Enter a keyword, metadata identifier, or client name to scan the neural repository.
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Pagination */}
                    {(filteredDocs.length > 0 || page > 0) && (
                        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-12 md:mt-16 pt-8 border-t border-slate-200/80 w-full mb-10 overflow-hidden box-border">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-[0.4em]">Index Position: {page + 1}</span>
                            <div className="flex gap-4">
                                <button disabled={page === 0} onClick={() => setPage(p => Math.max(0, p - 1))}
                                    className="px-6 md:px-8 py-3 bg-white border border-slate-200 shadow-sm text-[9px] md:text-[10px] font-black text-slate-600 hover:border-primary hover:text-primary rounded-2xl disabled:opacity-30 transition-all duration-300 active:scale-95 whitespace-nowrap">
                                    ← PREVIOUS
                                </button>
                                <button disabled={!hasNextPage} onClick={() => setPage(p => p + 1)}
                                    className="px-6 md:px-8 py-3 bg-primary text-white text-[9px] md:text-[10px] font-black uppercase tracking-widest rounded-2xl disabled:opacity-50 transition-all duration-300 shadow-[0_8px_20px_rgba(34,197,94,0.3)] hover:translate-y-[-2px] active:scale-95 whitespace-nowrap">
                                    NEXT →
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            {selectedDoc && <PreviewModal doc={selectedDoc} onClose={() => setSelectedDoc(null)} />}
        </div>
    )
}

export default SearchPage
