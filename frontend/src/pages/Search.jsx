import React, { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { Search, FileText, ChevronRight, Calendar, ExternalLink, X, Eye, Download, Clock, Building2, FileType, LayoutGrid, Brain, Sparkles, Trash2, Layers } from 'lucide-react'
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig'
import SearchResult from '../components/SearchResult'

const PreviewModal = ({ doc, onClose }) => {
    const fileExt = doc.name.split('.').pop().toLowerCase()
    const isImage = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg'].includes(fileExt)
    const isCad = ['dwg', 'dxf', 'sldprt', 'sldasm', 'slddrw', 'prt', 'asm', 'ipt', 'iam', 'catpart', 'catproduct', '3ds', 'sat', 'fbx', 'dae', 'step', 'stp', 'iges', 'igs', 'stl', 'obj'].includes(fileExt)
    const isRenderable = ['pdf', 'txt'].includes(fileExt) || isImage
    const isOffice = ['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt'].includes(fileExt)
    const [viewMode, setViewMode] = useState((isRenderable) ? 'original' : 'neural')
    const [fullText, setFullText] = useState(null)
    const [loadingText, setLoadingText] = useState(false)

    useEffect(() => {
        document.body.style.overflow = 'hidden'
        
        // Fetch full text
        const fetchText = async () => {
            setLoadingText(true)
            try {
                const res = await fetch(getApiUrl(`/api/preview/${doc.id || doc.originalId}`), {
                    headers: { ...NGROK_HEADERS, 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
                })
                if (res.ok) {
                    const data = await res.json()
                    setFullText(data.text)
                }
            } catch (e) {
                console.error('Failed to fetch full text', e)
            } finally {
                setLoadingText(false)
            }
        }
        
        if (doc.id || doc.originalId) {
            fetchText()
        }
        
        return () => { document.body.style.overflow = '' }
    }, [doc])

    if (!doc) return null
    // ngrok-skip-browser-warning as a QUERY PARAM (the iframe/img tag can't send custom headers,
    // so without it ngrok would intercept with its warning page and the preview would fail).
    const fileUrl = getApiUrl(`/api/upload/preview?path=${encodeURIComponent(doc.path)}&token=${localStorage.getItem('auth_token')}&ngrok-skip-browser-warning=true`)

    const handleOpenLocal = async () => {
        try {
            const res = await fetch(getApiUrl('/api/upload/open-local'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...NGROK_HEADERS, 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` },
                body: JSON.stringify({ filePath: doc.path })
            });
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                const data = await res.json();
                if (!data.success) alert(data.error || 'Failed to open local file');
                return;
            }
            // Remote client (ngrok/LAN): server streamed the file. Open it inline in a new
            // tab so the browser previews PDFs/images directly; only force-download for
            // binary types the browser can't render (Content-Disposition: attachment).
            const disposition = res.headers.get('content-disposition') || '';
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            if (disposition.toLowerCase().startsWith('attachment')) {
                // Truly binary (CAD / SLDPRT / etc.) — browser can't preview, so download
                const a = document.createElement('a');
                a.href = url;
                a.download = doc.path.split(/[\\/]/).pop();
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            } else {
                // Inline disposition — open in a new tab so the browser uses its built-in
                // viewer (PDF.js, image viewer, etc.) instead of triggering a download
                window.open(url, '_blank', 'noopener');
            }
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err) {
            console.error('Error opening local file:', err);
        }
    }

    return createPortal(
        <div className="fixed inset-0 z-[1000] flex items-center justify-center p-5 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
            <div className="relative w-full h-full max-w-[1920px] bg-white sm:rounded-2xl shadow-2xl overflow-hidden flex flex-col border border-slate-200" onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-3 bg-white border-b border-slate-100 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-sm font-medium text-slate-900 truncate">{doc.name}</h2>
                            <div className="flex items-center gap-3 mt-0.5">
                                <button onClick={() => setViewMode('original')} className={`text-xs transition-colors ${viewMode === 'original' ? 'text-primary font-medium' : 'text-slate-400 hover:text-slate-700'}`}>Original</button>
                                <span className="text-slate-300">|</span>
                                <button onClick={() => setViewMode('neural')} className={`text-xs transition-colors ${viewMode === 'neural' ? 'text-primary font-medium' : 'text-slate-400 hover:text-slate-700'}`}>Extracted Text</button>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <button onClick={handleOpenLocal} className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg transition-colors" title="Open from Local Directory">
                            <ExternalLink className="w-4 h-4" />
                        </button>
                        <button onClick={onClose} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors" title="Close">
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-hidden relative">
                    {viewMode === 'original' ? (
                        isRenderable ? (
                            isImage ? (
                                <div className="w-full h-full flex items-center justify-center bg-slate-50 p-8">
                                    <img src={fileUrl} alt={doc.name} className="max-w-full max-h-full object-contain rounded-xl" />
                                </div>
                            ) : (
                                <iframe src={`${fileUrl}#toolbar=0`} className="w-full h-full border-none bg-slate-100" title="Document Preview" />
                            )
                        ) : isCad ? (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 p-8 text-center">
                                <div className="w-20 h-20 bg-orange-50 border border-orange-200 rounded-2xl flex items-center justify-center mb-6">
                                    <Layers className="w-10 h-10 text-orange-500" />
                                </div>
                                <h3 className="text-lg font-semibold text-slate-900 mb-2">{doc.name}</h3>
                                <p className="text-sm text-slate-500 mb-8 max-w-md">CAD files cannot be rendered in-browser. Open directly from your directory storage.</p>
                                <div className="flex gap-3">
                                    <button onClick={handleOpenLocal} className="flex items-center gap-2 px-5 py-2.5 bg-orange-500 hover:bg-orange-400 text-white text-sm font-medium rounded-lg transition-colors">
                                        <ExternalLink className="w-4 h-4" /> Open Native App
                                    </button>
                                    <button onClick={() => setViewMode('neural')} className="px-5 py-2.5 bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-900 text-sm font-medium rounded-lg transition-colors">
                                        View Extracted Text
                                    </button>
                                </div>
                            </div>
                        ) : isOffice ? (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 p-8 text-center">
                                <div className="w-20 h-20 bg-blue-50 border border-blue-200 rounded-2xl flex items-center justify-center mb-6">
                                    <FileType className="w-10 h-10 text-blue-500" />
                                </div>
                                <h3 className="text-lg font-semibold text-slate-900 mb-2">{doc.name}</h3>
                                <p className="text-sm text-slate-500 mb-8 max-w-md">Office files (Excel, Word, PowerPoint) cannot be rendered securely in-browser.</p>
                                <div className="flex gap-3">
                                    <button onClick={handleOpenLocal} className="flex items-center gap-2 px-5 py-2.5 bg-blue-500 hover:bg-blue-400 text-white text-sm font-medium rounded-lg transition-colors">
                                        <ExternalLink className="w-4 h-4" /> Open in Office
                                    </button>
                                    <button onClick={() => setViewMode('neural')} className="px-5 py-2.5 bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-900 text-sm font-medium rounded-lg transition-colors">
                                        View Extracted Text
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-50 p-8 text-center">
                                <Sparkles className="w-10 h-10 text-primary mb-4" />
                                <h3 className="text-base font-semibold text-slate-900 mb-2">Preview Unavailable</h3>
                                <p className="text-sm text-slate-500 mb-6">.{fileExt.toUpperCase()} cannot be rendered in-browser.</p>
                                <div className="flex gap-3">
                                    <button onClick={() => setViewMode('neural')} className="px-5 py-2.5 bg-primary hover:bg-primary-hover text-white text-sm font-medium rounded-lg transition-colors">View Extracted Text</button>
                                    <button onClick={handleOpenLocal} className="px-5 py-2.5 bg-slate-50 border border-slate-200 text-slate-700 hover:text-slate-900 text-sm font-medium rounded-lg transition-colors">Open from Local Storage</button>
                                </div>
                            </div>
                        )
                    ) : (
                        <div className="w-full h-full overflow-y-auto bg-slate-50 flex justify-center p-6">
                            <div className="w-full max-w-3xl bg-white border border-slate-200 rounded-xl p-6 h-fit">
                                {loadingText ? (
                                    <div className="flex items-center gap-3 text-slate-500">
                                        <div className="w-4 h-4 border-2 border-slate-200 border-t-primary rounded-full animate-spin" />
                                        <span className="text-sm font-medium">Fetching extracted text...</span>
                                    </div>
                                ) : (
                                    <pre className="text-sm text-slate-700 font-mono leading-relaxed whitespace-pre-wrap break-words">
                                        {fullText || 'No extracted text available for this file.'}
                                    </pre>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>,
        document.body
    )
}

const SearchPage = () => {
    const navigate = useNavigate()
    const [query, setQuery] = useState('')
    const [filteredDocs, setFilteredDocs] = useState([])
    const [selectedDoc, setSelectedDoc] = useState(null)
    const [activeFilter, setActiveFilter] = useState('All')
    const [filterValue, setFilterValue] = useState('')
    const [fileTypeFilter, setFileTypeFilter] = useState([])
    const [yearFilter, setYearFilter] = useState('')
    const [detectedIntent, setDetectedIntent] = useState(null)
    const [page, setPage] = useState(0)
    const [isLoading, setIsLoading] = useState(false)
    const [hasNextPage, setHasNextPage] = useState(false)
    const [knownPageCount, setKnownPageCount] = useState(1)
    const [ignoredIntents, setIgnoredIntents] = useState([])
    const [searchError, setSearchError] = useState(null)
    const [spellCorrection, setSpellCorrection] = useState(null)
    const [noSpellCorrect, setNoSpellCorrect] = useState(false)
    const [history, setHistory] = useState([])
    const [showHistory, setShowHistory] = useState(false)
    const [sortBy, setSortBy] = useState('relevance')
    const [suggestions, setSuggestions] = useState([])
    const [showSuggestions, setShowSuggestions] = useState(false)
    const [facets, setFacets] = useState(null)
    const [didYouMean, setDidYouMean] = useState(null)
    const searchControllerRef = useRef(null)
    const prevQueryRef = useRef(query)

    const openLocalFile = async (filePath) => {
        try {
            const res = await fetch(getApiUrl('/api/upload/open-local'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...NGROK_HEADERS, 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` },
                body: JSON.stringify({ filePath })
            })
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                const data = await res.json()
                if (!data.success) console.error('Failed to open local file:', data.error)
            } else {
                // Remote client: server streamed the file — trigger browser download/open
                const blob = await res.blob()
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = filePath.split(/[\\/]/).pop()
                document.body.appendChild(a)
                a.click()
                document.body.removeChild(a)
                setTimeout(() => URL.revokeObjectURL(url), 5000)
            }
        } catch (err) {
            console.error('Error opening local file:', err)
        }
    }

    useEffect(() => {
        const saved = localStorage.getItem('searchHistory')
        if (saved) { try { setHistory(JSON.parse(saved)) } catch (e) {} }
    }, [])

    const saveQueryToHistory = (q) => {
        if (!q || !q.trim() || q.trim().length < 3) return
        const newHistory = [q.trim(), ...history.filter(h => h.toLowerCase() !== q.trim().toLowerCase())].slice(0, 10)
        setHistory(newHistory)
        localStorage.setItem('searchHistory', JSON.stringify(newHistory))
    }

    const clearSearch = () => {
        setQuery(''); setActiveFilter('All'); setFilterValue(''); setFileTypeFilter([]); setYearFilter('');
        setIgnoredIntents([]); setPage(0); setSpellCorrection(null); setNoSpellCorrect(false);
    }

    // Reset noSpellCorrect when the user types a new query
    useEffect(() => {
        if (query !== prevQueryRef.current) {
            prevQueryRef.current = query;
            if (noSpellCorrect) setNoSpellCorrect(false);
        }
    }, [query])

    // Autocomplete suggestions — debounced 200ms
    useEffect(() => {
        const q = query.trim();
        if (q.length < 2) { setSuggestions([]); return; }
        const timer = setTimeout(async () => {
            try {
                const res = await fetch(getApiUrl(`/api/semantic-search/suggest?q=${encodeURIComponent(q)}`), {
                    headers: { ...NGROK_HEADERS, 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
                })
                if (!res.ok) return
                const data = await res.json()
                setSuggestions(data.suggestions || [])
            } catch (e) { /* silent */ }
        }, 200)
        return () => clearTimeout(timer)
    }, [query])

    const toggleIntent = (key) => {
        setIgnoredIntents(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key])
    }

    useEffect(() => { setPage(0); setKnownPageCount(1) }, [query, activeFilter, filterValue, fileTypeFilter, yearFilter, ignoredIntents])

    useEffect(() => {
        const fetchResults = async () => {
            const hasQuery = query.trim()
            const hasFilter = activeFilter !== 'All' && (filterValue.trim() || fileTypeFilter.length > 0 || yearFilter.trim())
            if (!hasQuery && !hasFilter) { setFilteredDocs([]); setDetectedIntent(null); setSearchError(null); return }
            setFilteredDocs([])
            setDetectedIntent(null)
            setSpellCorrection(null)
            setIsLoading(true)
            setSearchError(null)
            if (searchControllerRef.current) searchControllerRef.current.abort()
            searchControllerRef.current = new AbortController()
            try {
                const response = await fetch(getApiUrl('/api/semantic-search'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', ...NGROK_HEADERS, 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` },
                    signal: searchControllerRef.current.signal,
                    body: JSON.stringify({
                        query: query || '',
                        client: activeFilter === 'Client' ? filterValue : '',
                        project: activeFilter === 'Projects' ? filterValue : '',
                        fileType: activeFilter === 'File Type' && fileTypeFilter.length > 0 ? fileTypeFilter.join(',') : '',
                        year: activeFilter === 'Year' ? yearFilter : '',
                        product: activeFilter === 'Product' ? filterValue : '',
                        keyword: activeFilter === 'Keyword' ? filterValue : '',
                        ignoreIntents: ignoredIntents,
                        noSpellCorrect,
                        sortBy,
                        limit: 10,
                        offset: page * 10
                    })
                })
                const data = await response.json()
                if (data.spellCorrection) setSpellCorrection(data.spellCorrection)
                setFacets(data.facets || null)
                setDidYouMean(data.didYouMean || null)
                if (data.intent) {
                    const filteredIntent = { ...data.intent }
                    ignoredIntents.forEach(key => {
                        if (key === 'dimensions' || key === 'hasDimensionFormat') { delete filteredIntent.dimensions; delete filteredIntent.hasDimensionFormat }
                        else delete filteredIntent[key]
                    })
                    setDetectedIntent(filteredIntent)
                }
                const searchResults = (data.results || []).map((match, idx) => ({
                    id: match.id || `match-${idx}-${page}`,
                    name: match.name, path: match.path, date: match.date || 'Recent',
                    client: match.client || 'Unknown', project: match.project || 'General',
                    tags: match.tags || ['Verified'],
                    machine_category: match.machine_category, power_hp: match.power_hp,
                    technical_model: match.technical_model, chunk_text: match.chunk_text || '',
                    snippets: match.snippets || [],
                    structured_rows: match.structured_rows || null,
                    score: match.score,
                    matchType: match.matchType,
                    matchedTerms: match.matchedTerms,
                    totalTerms: match.totalTerms
                }))
                setFilteredDocs(searchResults)
                const nextExists = searchResults.length === 10
                setHasNextPage(nextExists)
                setKnownPageCount(prev => Math.max(prev, page + 1 + (nextExists ? 1 : 0)))
                setIsLoading(false)
            } catch (err) {
                if (err.name !== 'AbortError') {
                    console.error('Search error:', err);
                    setSearchError('Search failed. Please check your connection and try again.');
                    setIsLoading(false);
                }
            }
        }
        const timer = setTimeout(fetchResults, 300)
        return () => clearTimeout(timer)
    }, [query, activeFilter, filterValue, fileTypeFilter, yearFilter, page, ignoredIntents, noSpellCorrect, sortBy])

    return (
        <div className="max-w-4xl mx-auto space-y-6 animate-page-in">
            {/* Page header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900">Search</h1>
                    <p className="text-sm text-slate-500 mt-0.5">Find documents by keyword, client, or project metadata</p>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 border border-primary/20 rounded-lg">
                    <Brain className="w-3.5 h-3.5 text-primary" />
                    <span className="text-xs text-primary font-medium">AI Search</span>
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                </div>
            </div>

            {/* Search bar */}
            <div className="relative">
                <div className="flex items-center gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                        <input
                            type="text"
                            placeholder="Search for 'Paint Booth 3 HP' or client/project…"
                            value={query}
                            onChange={e => { setQuery(e.target.value); setShowSuggestions(true) }}
                            onFocus={() => { setShowHistory(true); setShowSuggestions(true) }}
                            onBlur={() => setTimeout(() => { setShowHistory(false); setShowSuggestions(false) }, 200)}
                            onKeyDown={e => { if (e.key === 'Enter') { saveQueryToHistory(query); setShowSuggestions(false) } else if (e.key === 'Escape') { setShowSuggestions(false) } }}
                            className="w-full bg-white border border-slate-200 rounded-xl pl-11 pr-10 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all shadow-sm"
                        />
                        {query && (
                            <button onClick={() => setQuery('')} className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-slate-100 rounded-lg transition-colors">
                                <X className="w-4 h-4 text-slate-400" />
                            </button>
                        )}
                        {showSuggestions && suggestions.length > 0 && (
                            <div className="absolute z-30 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden">
                                {suggestions.map((s, i) => (
                                    <button
                                        key={i}
                                        type="button"
                                        onMouseDown={e => { e.preventDefault(); setQuery(s.value); setShowSuggestions(false); saveQueryToHistory(s.value) }}
                                        className="w-full flex items-center gap-2 px-3 py-2 hover:bg-slate-50 transition-colors text-left"
                                    >
                                        <Search className="w-3 h-3 text-slate-300 shrink-0" />
                                        <span className="text-xs text-slate-700 truncate flex-1">{s.value}</span>
                                        <span className="text-[9px] uppercase tracking-wider text-slate-400">{s.type}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    {(query || activeFilter !== 'All') && (
                        <button onClick={clearSearch} className="flex items-center gap-1.5 px-3 py-3 bg-slate-50 border border-slate-200 text-slate-400 hover:text-red-500 hover:border-red-200 text-sm rounded-xl transition-all">
                            <Trash2 className="w-4 h-4" />
                        </button>
                    )}
                </div>

                {/* Search history dropdown */}
                {showHistory && history.length > 0 && (
                    <div className="absolute top-full mt-2 left-0 right-0 bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
                        <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100">
                            <div className="flex items-center gap-2">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                <span className="text-xs text-slate-400 uppercase tracking-wider">Recent</span>
                            </div>
                            <button
                                onMouseDown={e => { e.preventDefault(); setHistory([]); localStorage.removeItem('searchHistory'); setShowHistory(false) }}
                                className="text-xs text-slate-400 hover:text-red-500 transition-colors"
                            >Clear</button>
                        </div>
                        <div className="py-1 max-h-56 overflow-y-auto">
                            {history.map((h, i) => (
                                <button
                                    key={i}
                                    onMouseDown={e => { e.preventDefault(); setQuery(h); saveQueryToHistory(h); setShowHistory(false) }}
                                    className="w-full text-left px-4 py-2.5 flex items-center gap-3 hover:bg-slate-50 transition-colors group"
                                >
                                    <Search className="w-3.5 h-3.5 text-slate-300 group-hover:text-primary transition-colors" />
                                    <span className="text-sm text-slate-600 group-hover:text-slate-900 transition-colors truncate">{h}</span>
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-300 ml-auto shrink-0 transition-colors" />
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>

            {/* Filter bar */}
            <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg w-fit shadow-sm">
                {[
                    { id: 'All', icon: LayoutGrid },
                    { id: 'Client', icon: Building2 },
                    { id: 'Projects', icon: Layers },
                    { id: 'Year', icon: Calendar },
                    { id: 'File Type', icon: FileType }
                ].map(({ id, icon: Icon }) => (
                    <button
                        key={id}
                        onClick={() => { setActiveFilter(id); setFilterValue(''); setFileTypeFilter([]); setYearFilter('') }}
                        className={`flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${activeFilter === id ? 'bg-primary/10 text-primary' : 'text-slate-500 hover:text-slate-900'}`}
                    >
                        <Icon className="w-3.5 h-3.5" /> {id}
                    </button>
                ))}
            </div>

            {/* Sub-filter inputs */}
            {activeFilter !== 'All' && (
                <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
                    {(activeFilter === 'Client' || activeFilter === 'Projects' || activeFilter === 'Year') && (
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                            <input
                                type="text"
                                placeholder={`Filter by ${activeFilter} name…`}
                                value={activeFilter === 'Year' ? yearFilter : filterValue}
                                onChange={e => {
                                    if (activeFilter === 'Year') setYearFilter(e.target.value)
                                    else setFilterValue(e.target.value)
                                }}
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-9 pr-4 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/40 transition-all"
                            />
                        </div>
                    )}
                    {activeFilter === 'File Type' && (
                        <div className="flex flex-wrap gap-2">
                            {[
                                { label: 'PDF', ext: 'pdf', cls: 'text-red-600 border-red-200 bg-red-50' },
                                { label: 'DOCX', ext: 'docx', cls: 'text-blue-600 border-blue-200 bg-blue-50' },
                                { label: 'XLSX', ext: 'xlsx', cls: 'text-primary border-primary/20 bg-primary/10' },
                                { label: 'TXT', ext: 'txt', cls: 'text-amber-600 border-amber-200 bg-amber-50' },
                                { label: 'CAD', ext: 'cad', cls: 'text-orange-600 border-orange-200 bg-orange-50' },
                                { label: 'Images', ext: 'images', cls: 'text-purple-600 border-purple-200 bg-purple-50' }
                            ].map(item => (
                                <button
                                    key={item.label}
                                    onClick={() => setFileTypeFilter(prev =>
                                        prev.includes(item.ext) ? prev.filter(e => e !== item.ext) : [...prev, item.ext]
                                    )}
                                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                                        fileTypeFilter.includes(item.ext) ? item.cls : 'text-slate-500 border-slate-200 hover:text-slate-900 hover:border-slate-300'
                                    }`}
                                >
                                    {item.label}
                                </button>
                            ))}
                            {fileTypeFilter.length > 0 && (
                                <button
                                    onClick={() => setFileTypeFilter([])}
                                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-400 hover:text-red-500 hover:border-red-200 transition-colors flex items-center gap-1"
                                >
                                    <X className="w-3 h-3" /> Clear
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Spell correction notice — passive, auto-applied */}
            {spellCorrection && (
                <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-slate-500">
                    <Sparkles className="w-3 h-3 text-amber-500 shrink-0" />
                    <span>
                        Auto-corrected from <span className="italic">"{spellCorrection.original}"</span> to <strong className="font-semibold text-slate-700">"{spellCorrection.corrected}"</strong>
                    </span>
                </div>
            )}

            {/* Faceted filter chips — sourced from doc_metadata (user-entered fields only).
                Order: Client, Project, Product, Keywords, Year, File Type. */}
            {facets && filteredDocs.length > 0 && (
                (Object.keys(facets.client || {}).length > 0 ||
                 Object.keys(facets.project || {}).length > 0 ||
                 Object.keys(facets.product || {}).length > 0 ||
                 Object.keys(facets.keywords || {}).length > 0 ||
                 Object.keys(facets.year || {}).length > 0 ||
                 Object.keys(facets.fileType || {}).length > 0) && (
                    <div className="flex items-center flex-wrap gap-1.5">
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 mr-1">Refine:</span>

                        {/* Client facet (user-entered clientName) */}
                        {Object.entries(facets.client || {}).sort((a,b) => b[1]-a[1]).slice(0, 6).map(([name, count]) => {
                            const active = activeFilter === 'Client' && filterValue === name
                            return (
                                <button
                                    key={`c-${name}`}
                                    onClick={() => {
                                        if (active) { setActiveFilter('All'); setFilterValue('') }
                                        else { setActiveFilter('Client'); setFilterValue(name); setYearFilter(''); setFileTypeFilter([]) }
                                    }}
                                    className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${active ? 'bg-primary text-white border-primary' : 'bg-white text-slate-600 border-slate-200 hover:border-primary/40 hover:text-primary'}`}
                                >
                                    {name} <span className="opacity-60">({count})</span>
                                </button>
                            )
                        })}

                        {/* Project facet (user-entered projectName) */}
                        {Object.entries(facets.project || {}).sort((a,b) => b[1]-a[1]).slice(0, 5).map(([name, count]) => {
                            const active = activeFilter === 'Projects' && filterValue === name
                            return (
                                <button
                                    key={`pr-${name}`}
                                    onClick={() => {
                                        if (active) { setActiveFilter('All'); setFilterValue('') }
                                        else { setActiveFilter('Projects'); setFilterValue(name); setYearFilter(''); setFileTypeFilter([]) }
                                    }}
                                    className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${active ? 'bg-primary text-white border-primary' : 'bg-white text-blue-600 border-blue-200 hover:border-primary/40 hover:text-primary'}`}
                                >
                                    {name} <span className="opacity-60">({count})</span>
                                </button>
                            )
                        })}

                        {/* Product facet (user-entered productName) */}
                        {Object.entries(facets.product || {}).sort((a,b) => b[1]-a[1]).slice(0, 6).map(([name, count]) => {
                            const active = activeFilter === 'Product' && filterValue === name
                            return (
                                <button
                                    key={`p-${name}`}
                                    onClick={() => {
                                        if (active) { setActiveFilter('All'); setFilterValue('') }
                                        else { setActiveFilter('Product'); setFilterValue(name); setYearFilter(''); setFileTypeFilter([]) }
                                    }}
                                    className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${active ? 'bg-primary text-white border-primary' : 'bg-white text-emerald-600 border-emerald-200 hover:border-primary/40 hover:text-primary'}`}
                                >
                                    {name} <span className="opacity-60">({count})</span>
                                </button>
                            )
                        })}

                        {/* Keywords facet (user-entered keywords[] split into tags) */}
                        {Object.entries(facets.keywords || {}).sort((a,b) => b[1]-a[1]).slice(0, 6).map(([name, count]) => {
                            const active = activeFilter === 'Keyword' && filterValue === name
                            return (
                                <button
                                    key={`kw-${name}`}
                                    onClick={() => {
                                        if (active) { setActiveFilter('All'); setFilterValue('') }
                                        else { setActiveFilter('Keyword'); setFilterValue(name); setYearFilter(''); setFileTypeFilter([]) }
                                    }}
                                    className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${active ? 'bg-primary text-white border-primary' : 'bg-white text-purple-600 border-purple-200 hover:border-primary/40 hover:text-primary'}`}
                                >
                                    {name} <span className="opacity-60">({count})</span>
                                </button>
                            )
                        })}

                        {/* Year facet (user-entered year only) */}
                        {Object.entries(facets.year || {}).sort((a,b) => b[0].localeCompare(a[0])).slice(0, 4).map(([year, count]) => {
                            const active = activeFilter === 'Year' && yearFilter === year
                            return (
                                <button
                                    key={`y-${year}`}
                                    onClick={() => {
                                        if (active) { setActiveFilter('All'); setYearFilter('') }
                                        else { setActiveFilter('Year'); setYearFilter(year); setFilterValue(''); setFileTypeFilter([]) }
                                    }}
                                    className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${active ? 'bg-primary text-white border-primary' : 'bg-white text-slate-600 border-slate-200 hover:border-primary/40 hover:text-primary'}`}
                                >
                                    {year} <span className="opacity-60">({count})</span>
                                </button>
                            )
                        })}

                        {/* File type facet (literal extension) */}
                        {Object.entries(facets.fileType || {}).sort((a,b) => b[1]-a[1]).slice(0, 4).map(([ft, count]) => {
                            const active = fileTypeFilter.includes(ft)
                            return (
                                <button
                                    key={`f-${ft}`}
                                    onClick={() => {
                                        if (active) {
                                            setFileTypeFilter(prev => prev.filter(e => e !== ft))
                                            if (fileTypeFilter.length === 1) setActiveFilter('All')
                                        } else {
                                            setActiveFilter('File Type')
                                            setFileTypeFilter(prev => [...prev, ft])
                                            setFilterValue(''); setYearFilter('')
                                        }
                                    }}
                                    className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${active ? 'bg-primary text-white border-primary' : 'bg-white text-slate-600 border-slate-200 hover:border-primary/40 hover:text-primary'}`}
                                >
                                    {ft.toUpperCase()} <span className="opacity-60">({count})</span>
                                </button>
                            )
                        })}
                    </div>
                )
            )}

            {/* Detected intent chips */}
            {detectedIntent && (detectedIntent.category || detectedIntent.hp || detectedIntent.year || detectedIntent.model || detectedIntent.dimensions) && (
                <div className="flex items-center flex-wrap gap-2">
                    <span className="flex items-center gap-1.5 text-xs text-primary">
                        <Sparkles className="w-3.5 h-3.5" /> Smart filters:
                    </span>
                    {detectedIntent.category && (
                        <button onClick={() => toggleIntent('category')} className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-600 text-xs rounded-lg hover:border-red-200 hover:text-red-500 transition-colors">
                            {detectedIntent.category} <X className="w-3 h-3" />
                        </button>
                    )}
                    {detectedIntent.hp && (
                        <button onClick={() => toggleIntent('hp')} className="flex items-center gap-1.5 px-2.5 py-1 bg-blue-50 border border-blue-200 text-blue-600 text-xs rounded-lg hover:border-red-200 hover:text-red-500 transition-colors">
                            {detectedIntent.hp} HP <X className="w-3 h-3" />
                        </button>
                    )}
                    {detectedIntent.model && (
                        <button onClick={() => toggleIntent('model')} className="flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 border border-slate-200 text-slate-600 text-xs rounded-lg hover:border-red-200 hover:text-red-500 transition-colors">
                            {detectedIntent.model} <X className="w-3 h-3" />
                        </button>
                    )}
                    {(detectedIntent.isDimensionSearch && detectedIntent.dimensions && (detectedIntent.dimensions.L != null || detectedIntent.dimensions.W != null || detectedIntent.dimensions.H != null)) && (
                        <button onClick={() => toggleIntent('dimensions')} className="flex items-center gap-1.5 px-2.5 py-1 bg-indigo-50 border border-indigo-200 text-indigo-600 text-xs rounded-lg hover:border-red-200 hover:text-red-500 transition-colors">
                            {`${detectedIntent.dimensions.L != null ? `L:${detectedIntent.dimensions.L}m ` : ''}${detectedIntent.dimensions.W != null ? `W:${detectedIntent.dimensions.W}m ` : ''}${detectedIntent.dimensions.H != null ? `H:${detectedIntent.dimensions.H}m` : ''}`.trim()}
                            <X className="w-3 h-3" />
                        </button>
                    )}
                    {detectedIntent.year && (
                        <button onClick={() => toggleIntent('year')} className="flex items-center gap-1.5 px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-600 text-xs rounded-lg hover:border-red-200 hover:text-red-500 transition-colors">
                            {detectedIntent.year} <X className="w-3 h-3" />
                        </button>
                    )}
                </div>
            )}

            {/* Search error */}
            {searchError && !isLoading && (
                <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
                    <span className="text-sm">{searchError}</span>
                    <button onClick={() => setSearchError(null)} className="ml-auto p-1 hover:bg-red-100 rounded-lg transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* Results */}
            <div className="premium-card overflow-hidden">
                {/* Result count */}
                <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100">
                    <span className="text-xs text-slate-400">
                        {isLoading ? 'Searching…' : filteredDocs.length > 0 ? `${filteredDocs.length} result${filteredDocs.length !== 1 ? 's' : ''} · Page ${page + 1}` : 'No results'}
                    </span>
                    {filteredDocs.length > 0 && (
                        <div className="flex items-center gap-2">
                            <label className="text-[10px] uppercase tracking-wider text-slate-400">Sort</label>
                            <select
                                value={sortBy}
                                onChange={e => setSortBy(e.target.value)}
                                className="text-xs bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-600 outline-none hover:border-primary/40 focus:border-primary/40 transition-colors"
                            >
                                <option value="relevance">Relevance</option>
                                <option value="date_desc">Newest first</option>
                                <option value="date_asc">Oldest first</option>
                                <option value="name_asc">Name A→Z</option>
                                <option value="name_desc">Name Z→A</option>
                            </select>
                        </div>
                    )}
                </div>

                {isLoading && filteredDocs.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-3">
                        <div className="w-8 h-8 border-2 border-slate-200 border-t-primary rounded-full animate-spin" />
                        <span className="text-xs text-slate-400 uppercase tracking-wider">Scanning registry…</span>
                    </div>
                ) : filteredDocs.length > 0 ? (
                    <div className="divide-y divide-slate-100">
                        {filteredDocs.map((doc, idx) => (
                            <SearchResult
                                key={doc.id || idx}
                                {...doc}
                                query={query}
                                onPreview={() => {
                                    // Fire-and-forget click tracking (learning-to-rank signal)
                                    if (query.trim()) {
                                        fetch(getApiUrl('/api/semantic-search/click'), {
                                            method: 'POST',
                                            headers: { 'Content-Type': 'application/json', ...NGROK_HEADERS, 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` },
                                            body: JSON.stringify({ query: query.trim(), docId: doc.id, fileName: doc.name, position: idx + page * 10, score: doc.score })
                                        }).catch(() => {})
                                    }
                                    const ext = doc.name.split('.').pop().toLowerCase()
                                    const isCad = ['dwg', 'dxf', 'sldprt', 'sldasm', 'slddrw', 'prt', 'asm', 'ipt', 'iam', 'catpart', 'catproduct', '3ds', 'sat', 'fbx', 'dae', 'step', 'stp', 'iges', 'igs', 'stl', 'obj'].includes(ext)
                                    const isOffice = ['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'csv'].includes(ext)
                                    if (isCad) navigate(`/cad-preview/${doc.id}`)
                                    else if (isOffice) {
                                        // Route Office files to the dedicated preview page (same UX as CAD)
                                        // — gives user "Open in Excel/Word/PowerPoint" + "Download File" buttons
                                        // instead of forcing a direct download.
                                        navigate(`/office-preview/${doc.id}`, {
                                            state: { name: doc.name, path: doc.path, client: doc.client, project: doc.project }
                                        })
                                    }
                                    else setSelectedDoc(doc)
                                }}
                            />
                        ))}
                    </div>
                ) : !isLoading && (query.trim() || activeFilter !== 'All') ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                        <Search className="w-8 h-8 text-slate-300 mb-3" />
                        <p className="text-sm text-slate-500 font-medium">No documents found</p>
                        <p className="text-xs text-slate-400 mt-1">Try different keywords or adjust your filters</p>
                        {didYouMean && didYouMean.suggestions?.length > 0 && (
                            <div className="mt-4 flex flex-col items-center gap-2">
                                <p className="text-xs text-slate-500">Did you mean:</p>
                                <div className="flex flex-wrap items-center justify-center gap-2">
                                    {didYouMean.suggestions.map((sug, i) => {
                                        const newQuery = query.replace(new RegExp(`\\b${didYouMean.original}\\b`, 'i'), sug)
                                        return (
                                            <button
                                                key={i}
                                                onClick={() => { setQuery(newQuery); saveQueryToHistory(newQuery) }}
                                                className="text-xs px-3 py-1 rounded-lg bg-primary/10 text-primary border border-primary/20 hover:bg-primary hover:text-white transition-colors"
                                            >
                                                {sug}
                                            </button>
                                        )
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-24 text-center">
                        <div className="w-16 h-16 bg-primary/10 border border-primary/20 rounded-2xl flex items-center justify-center mb-4">
                            <Search className="w-7 h-7 text-primary" />
                        </div>
                        <h3 className="text-sm font-semibold text-slate-900 mb-1">Start your search</h3>
                        <p className="text-xs text-slate-500 max-w-xs">Enter a keyword, client name, or project to scan the knowledge base</p>
                    </div>
                )}
            </div>

            {/* Pagination */}
            {(filteredDocs.length > 0 || page > 0) && (
                <div className="flex items-center justify-center gap-1">
                    {/* Previous arrow */}
                    <button
                        disabled={page === 0}
                        onClick={() => setPage(p => Math.max(0, p - 1))}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-primary hover:border-primary/30 disabled:opacity-30 transition-colors text-sm font-medium"
                    >
                        ‹
                    </button>

                    {/* Numbered page buttons */}
                    {Array.from({ length: knownPageCount }, (_, i) => (
                        <button
                            key={i}
                            onClick={() => setPage(i)}
                            className={`w-8 h-8 flex items-center justify-center rounded-lg text-xs font-semibold transition-colors ${
                                page === i
                                    ? 'bg-primary text-white shadow-sm'
                                    : 'border border-slate-200 text-slate-600 hover:border-primary/30 hover:text-primary'
                            }`}
                        >
                            {i + 1}
                        </button>
                    ))}

                    {/* Next arrow */}
                    <button
                        disabled={!hasNextPage}
                        onClick={() => setPage(p => p + 1)}
                        className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-primary hover:border-primary/30 disabled:opacity-30 transition-colors text-sm font-medium"
                    >
                        ›
                    </button>
                </div>
            )}

            {selectedDoc && <PreviewModal doc={selectedDoc} onClose={() => setSelectedDoc(null)} />}
        </div>
    )
}

export default SearchPage
