import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
    BookOpen, Upload, Search, ShieldCheck, Settings, Brain, ArrowRight,
    LifeBuoy, ChevronDown, ChevronUp, FileText, FolderOpen, Tag, Zap,
    CheckCircle2, AlertCircle, Info, Clock, Database, Filter, SlidersHorizontal,
    KeyRound, RefreshCw, FileSearch, Layers, BarChart3, Eye, Users
} from 'lucide-react'

/* ─── Quick-nav cards ─────────────────────────────────────────── */
const guides = [
    {
        title: 'Upload Documents',
        text: 'Queue files for indexing, monitor progress, and review failed items from the upload workspace.',
        to: '/upload',
        icon: Upload,
        color: 'bg-slate-950',
    },
    {
        title: 'Search Knowledge',
        text: 'Use semantic and keyword search to locate documents, assets, and indexed text quickly.',
        to: '/search',
        icon: Search,
        color: 'bg-slate-950',
    },
    {
        title: 'Admin Operations',
        text: 'Review system health, queue activity, and repository metrics from the authority hub.',
        to: '/admin',
        icon: ShieldCheck,
        color: 'bg-slate-950',
    },
    {
        title: 'Tune Settings',
        text: 'Adjust workspace, AI, retrieval, and security configuration from the control center.',
        to: '/settings',
        icon: Settings,
        color: 'bg-slate-950',
    },
]

/* ─── Step badge ──────────────────────────────────────────────── */
const Step = ({ n, children }) => (
    <div className="flex items-start gap-4">
        <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/25 text-primary text-xs font-black flex items-center justify-center shrink-0 mt-0.5">
            {n}
        </div>
        <p className="text-sm text-slate-700 leading-relaxed">{children}</p>
    </div>
)

/* ─── Tip badge ───────────────────────────────────────────────── */
const Tip = ({ icon: Icon = Info, color = 'text-primary bg-primary/8', children }) => (
    <div className={`flex items-start gap-3 rounded-xl px-4 py-3 ${color}`}>
        <Icon className="w-4 h-4 mt-0.5 shrink-0" />
        <p className="text-xs leading-relaxed">{children}</p>
    </div>
)

/* ─── Collapsible section ─────────────────────────────────────── */
const Section = ({ icon: Icon, accent, label, title, intro, children }) => {
    const [open, setOpen] = useState(true)
    return (
        <div className="rounded-3xl border border-slate-200 bg-white overflow-hidden shadow-[0_4px_24px_rgba(15,23,42,0.06)]">
            {/* Header */}
            <button
                onClick={() => setOpen(o => !o)}
                className="w-full flex items-center justify-between gap-4 px-8 py-6 text-left hover:bg-slate-50/60 transition-colors"
            >
                <div className="flex items-center gap-4">
                    <div className={`w-11 h-11 rounded-2xl flex items-center justify-center text-white ${accent}`}>
                        <Icon className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="text-[10px] font-black uppercase tracking-[0.22em] text-slate-400">{label}</p>
                        <h2 className="font-display text-lg font-bold text-slate-950 leading-none mt-0.5">{title}</h2>
                    </div>
                </div>
                {open ? <ChevronUp className="w-5 h-5 text-slate-400" /> : <ChevronDown className="w-5 h-5 text-slate-400" />}
            </button>

            {open && (
                <div className="px-8 pb-8 border-t border-slate-100">
                    {intro && <p className="mt-6 text-sm text-slate-600 leading-relaxed max-w-3xl">{intro}</p>}
                    <div className="mt-6">{children}</div>
                </div>
            )}
        </div>
    )
}

/* ─── Sub-section heading ─────────────────────────────────────── */
const Sub = ({ icon: Icon, children }) => (
    <div className="flex items-center gap-2 mt-8 mb-3">
        {Icon && <Icon className="w-4 h-4 text-primary" />}
        <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-500">{children}</h3>
    </div>
)

/* ─── Feature pill ────────────────────────────────────────────── */
const Pill = ({ children }) => (
    <span className="inline-flex items-center px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600 mr-2 mb-2">
        {children}
    </span>
)

/* ─── Page ────────────────────────────────────────────────────── */
const HelpPage = () => {
    return (
        <div className="max-w-7xl mx-auto py-14 px-8 animate-page-in relative">
            <div className="absolute inset-x-0 top-0 h-72 bg-gradient-to-b from-primary/10 via-transparent to-transparent pointer-events-none" />

            <div className="relative z-10 space-y-12">

                {/* ── Hero ──────────────────────────────────────────────────── */}
                <div className="flex items-start justify-between gap-8 flex-col lg:flex-row">
                    <div className="max-w-3xl">
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-slate-200 text-[10px] font-black uppercase tracking-[0.28em] text-slate-500 shadow-sm mb-6">
                            <LifeBuoy className="w-3.5 h-3.5 text-primary" />
                            Help Center
                        </div>
                        <h1 className="font-display text-4xl md:text-5xl font-bold text-slate-950 leading-none">
                            Everything you need to operate<br />the workspace with confidence.
                        </h1>
                        <p className="mt-5 text-base text-slate-600 leading-relaxed max-w-2xl">
                            Use this page as a launch point for uploads, search, system administration, and AI-assisted
                            workflows. Each section below contains step-by-step guidance, tips, and best practices.
                        </p>
                    </div>

                    <div className="bg-white rounded-[2rem] p-6 border border-slate-200 shadow-[0_20px_60px_rgba(15,23,42,0.08)] min-w-[300px]">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-12 h-12 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                                <Brain className="w-6 h-6" />
                            </div>
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-[0.24em] text-slate-500">Neural Guide</p>
                                <p className="font-display text-xl font-bold text-slate-900">Fast Start</p>
                            </div>
                        </div>
                        <p className="text-sm text-slate-600 leading-relaxed mb-4">
                            Recommended flow: upload files, verify processing, test search quality, then tune settings if retrieval needs adjustment.
                        </p>
                        <div className="space-y-2">
                            {[
                                { n: '1', text: 'Upload documents with client + project tags' },
                                { n: '2', text: 'Monitor queue until all files are Indexed' },
                                { n: '3', text: 'Run a test search to verify recall' },
                                { n: '4', text: 'Adjust chunk size or similarity threshold if needed' },
                            ].map(s => (
                                <div key={s.n} className="flex items-center gap-3 text-xs text-slate-600">
                                    <div className="w-5 h-5 rounded-full bg-primary/10 text-primary font-bold text-[10px] flex items-center justify-center shrink-0">{s.n}</div>
                                    {s.text}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                {/* ── Quick Nav ─────────────────────────────────────────────── */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {guides.map((guide) => (
                        <Link
                            key={guide.title}
                            to={guide.to}
                            className="bg-white rounded-3xl p-7 border border-slate-200 shadow-[0_4px_24px_rgba(15,23,42,0.06)] group hover:-translate-y-1 hover:shadow-[0_12px_40px_rgba(15,23,42,0.10)] transition-all"
                        >
                            <div className="flex items-start justify-between gap-4">
                                <div>
                                    <div className={`w-14 h-14 rounded-2xl ${guide.color} text-white flex items-center justify-center shadow-sm`}>
                                        <guide.icon className="w-6 h-6" />
                                    </div>
                                    <h2 className="font-display text-xl font-bold text-slate-950 mt-5">{guide.title}</h2>
                                    <p className="mt-2 text-sm text-slate-500 leading-relaxed max-w-sm">{guide.text}</p>
                                </div>
                                <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-all shrink-0">
                                    <ArrowRight className="w-4 h-4" />
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>

                {/* ── Detailed Sections ─────────────────────────────────────── */}

                {/* UPLOAD */}
                <Section
                    icon={Upload}
                    accent="bg-slate-900"
                    label="Section Guide"
                    title="How to Upload Documents"
                    intro="The Upload page accepts PDF, Word, Excel, PowerPoint, CSV, CAD drawings, and images. Files are queued for background indexing — you do not need to wait on the page for processing to finish."
                >
                    <Sub icon={FileText}>Supported File Types</Sub>
                    <div className="flex flex-wrap mb-2">
                        {['PDF', 'DOCX / DOC', 'XLSX / XLS', 'PPTX / PPT', 'CSV', 'TXT', 'DWG / DXF', 'STEP / STP', 'IGES', 'JPG / PNG'].map(f => <Pill key={f}>{f}</Pill>)}
                    </div>
                    <Tip icon={AlertCircle} color="text-amber-700 bg-amber-50">
                        Maximum file size is 100 MB per file. CAD and image files are indexed by metadata only — their text content is not extracted.
                    </Tip>

                    <Sub icon={FolderOpen}>Step-by-Step: Uploading a File</Sub>
                    <div className="space-y-4">
                        <Step n="1">Open the <strong>Upload</strong> page from the sidebar. Drag and drop files onto the upload zone, or click <em>Browse</em> to select from disk.</Step>
                        <Step n="2">Fill in the metadata fields: <strong>Client</strong>, <strong>Project / QN</strong>, <strong>Product Name</strong>, <strong>Year</strong>, and optional keywords. These fields power the search filters and significantly improve result quality.</Step>
                        <Step n="3">Click <strong>Upload</strong>. Files are queued immediately and the status column shows <em>Pending → Processing → Indexed</em>.</Step>
                        <Step n="4">If a file shows <em>Failed</em>, hover over the status to read the error. Common causes: password-protected PDF, corrupt file, or unsupported encoding. Fix the source file and re-upload.</Step>
                        <Step n="5">Once <em>Indexed</em>, the document is searchable within seconds. No page refresh needed.</Step>
                    </div>

                    <Sub icon={Tag}>Metadata Best Practices</Sub>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-1">
                        {[
                            { label: 'Client Name', tip: 'Use the exact client company name. This becomes the primary filter in Search and Clients pages.' },
                            { label: 'Project / QN', tip: 'Enter the quotation or project number. Enables project-level filtering.' },
                            { label: 'Product Name', tip: 'e.g. "Paint Booth", "Hot Air Oven". Drives product-category search matching.' },
                            { label: 'Keywords', tip: 'Comma-separated tags: "spray booth, 3m, side draft". Boosts retrieval for niche terms.' },
                        ].map(m => (
                            <div key={m.label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <p className="text-xs font-bold text-slate-800 mb-1">{m.label}</p>
                                <p className="text-xs text-slate-600 leading-relaxed">{m.tip}</p>
                            </div>
                        ))}
                    </div>

                    <Sub icon={Clock}>Bulk / Folder Uploads</Sub>
                    <div className="space-y-3">
                        <Step n="1">Use <strong>Scan Folder</strong> (Admin → Folder Scanner) to recursively index an entire directory. This is the fastest way to load 100+ files at once.</Step>
                        <Step n="2">The scanner infers client and project from the folder path structure. Review the pre-fill before confirming the scan.</Step>
                        <Step n="3">Duplicate files (same filename + content hash) are automatically skipped — no double-indexing.</Step>
                    </div>
                </Section>

                {/* SEARCH */}
                <Section
                    icon={Search}
                    accent="bg-indigo-600"
                    label="Section Guide"
                    title="How to Search the Knowledge Base"
                    intro="Search combines MongoDB full-text keyword matching with vector (semantic) similarity from the embedded Python service. Both run in parallel — results from both are merged and ranked together."
                >
                    <Sub icon={Zap}>Search Modes</Sub>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {[
                            { title: 'Keyword', desc: 'Exact word match against all indexed text and metadata. Best for model numbers, client names, project codes.' },
                            { title: 'Semantic', desc: 'Vector similarity from the AI embedding model. Finds synonyms and related concepts — e.g. "surface preparation" matches "pretreatment".' },
                            { title: 'Dimension', desc: 'Detects size tokens like "3000mm x 1500mm" or "elgi 60mm" and scores documents with matching dimensions highest.' },
                        ].map(m => (
                            <div key={m.title} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <p className="text-xs font-bold text-primary mb-2">{m.title}</p>
                                <p className="text-xs text-slate-600 leading-relaxed">{m.desc}</p>
                            </div>
                        ))}
                    </div>

                    <Sub icon={FileSearch}>How to Write a Good Query</Sub>
                    <div className="space-y-4">
                        <Step n="1"><strong>Be specific with product names.</strong> "paint booth YONEX 2022" returns better results than "painting document". The system detects company, year, and product automatically.</Step>
                        <Step n="2"><strong>Include size when you know it.</strong> "60mm blower" or "3000 x 1500 x 2200 mm paint booth" will trigger dimension scoring and surface matching specs first.</Step>
                        <Step n="3"><strong>Use full phrases, not abbreviations.</strong> "hot air oven" outperforms "HAO" — unless the abbreviation appears in the file text itself.</Step>
                        <Step n="4"><strong>Drop filler words.</strong> The system already filters out "what", "the", "show me", "find" — you do not need to write formal sentences.</Step>
                        <Step n="5"><strong>Use filters for precision.</strong> Set the Client or File Type filter when you know the document belongs to a specific customer or is a CAD file.</Step>
                    </div>

                    <Sub icon={Filter}>Using Filters</Sub>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {[
                            { label: 'Client Filter', tip: 'Restricts results to a specific client. Select from the dropdown — populated from your uploaded documents.' },
                            { label: 'File Type Filter', tip: 'Narrow to PDF, DOCX, DWG, etc. Useful when you know the document format (e.g. "only CAD files").' },
                            { label: 'Result Count', tip: '1-2 keyword query → up to 20 results. 3+ keyword query → top 10 most relevant results shown.' },
                            { label: 'Match Type', tip: 'Results show Exact / High / Partial match badge. Exact = all query words found in that chunk.' },
                        ].map(m => (
                            <div key={m.label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <p className="text-xs font-bold text-slate-800 mb-1">{m.label}</p>
                                <p className="text-xs text-slate-600 leading-relaxed">{m.tip}</p>
                            </div>
                        ))}
                    </div>

                    <Sub icon={Eye}>Reading Results</Sub>
                    <div className="space-y-3">
                        <Step n="1">Each card shows the <strong>document name, client, project, score</strong>, and a <strong>text excerpt</strong> from the most relevant chunk inside the file.</Step>
                        <Step n="2">Click the <strong>eye icon</strong> to open the file: PDF/images open in the browser preview, Office files (Word/Excel) open in the local desktop app, CAD files open in the in-app CAD viewer.</Step>
                        <Step n="3">The <strong>score</strong> shown is normalised 0–100. Scores above 60 indicate a strong match. Scores below 20 are likely noise — use filters to narrow.</Step>
                    </div>

                    <Tip icon={CheckCircle2} color="text-emerald-700 bg-emerald-50">
                        If results are poor for a specific document, run <strong>Rebuild Search Blobs</strong> from Admin → Maintenance. This regenerates the search index with the latest metadata.
                    </Tip>
                </Section>

                {/* ADMIN */}
                <Section
                    icon={ShieldCheck}
                    accent="bg-rose-600"
                    label="Section Guide"
                    title="Admin Operations"
                    intro="The Admin panel gives full visibility into system health, document processing, and the embedding pipeline. Only admin-role accounts can access this area."
                >
                    <Sub icon={BarChart3}>What to Monitor</Sub>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {[
                            { label: 'Queue Status', tip: 'Shows files currently Pending, Processing, or Failed. A large Pending count with no movement means the worker process has stalled — restart the backend.' },
                            { label: 'Index Count', tip: 'Total number of indexed chunks. Divide by your average chunks-per-doc to estimate document count. Use this to verify bulk uploads completed.' },
                            { label: 'Vector DB Status', tip: 'Shows whether the Python embedding service (Qdrant) is online. If Offline, semantic search is disabled — keyword search still works.' },
                            { label: 'Failed Files', tip: 'Review error reasons. Most failures are corrupt files or encoding issues. Re-export from the source and re-upload.' },
                        ].map(m => (
                            <div key={m.label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <p className="text-xs font-bold text-slate-800 mb-1">{m.label}</p>
                                <p className="text-xs text-slate-600 leading-relaxed">{m.tip}</p>
                            </div>
                        ))}
                    </div>

                    <Sub icon={Database}>Maintenance Tasks</Sub>
                    <div className="space-y-4">
                        <Step n="1"><strong>Rebuild Search Blobs</strong> — Run this after bulk uploads or metadata edits. It regenerates the search_blob field for all chunks to include the latest client/project/keyword data. Takes ~1–5 minutes for large corpora.</Step>
                        <Step n="2"><strong>Purge Vector Store</strong> — Clears the Qdrant collection. Use only when you want to re-embed everything from scratch (e.g. after changing the embedding model). Re-upload or re-process all files afterwards.</Step>
                        <Step n="3"><strong>Clear Failed Queue</strong> — Removes all Failed entries from the queue log. Does not delete documents — only clears the status log.</Step>
                        <Step n="4"><strong>Activity Logs</strong> — Every upload, search, and admin action is logged with timestamp. Export logs from the Admin panel for auditing.</Step>
                    </div>

                    <Sub icon={Users}>User Management</Sub>
                    <div className="space-y-3">
                        <Step n="1">The default admin account is created from the <code className="text-xs bg-slate-100 px-1 rounded">ADMIN_PASSWORD</code> environment variable on first start.</Step>
                        <Step n="2">Additional users can be added via the Admin → Users section. Assign <em>viewer</em> role to restrict to search-only access.</Step>
                        <Step n="3">Tokens expire after the configured session duration. Increase this in Settings → Security if users report frequent logouts.</Step>
                    </div>

                    <Tip icon={AlertCircle} color="text-rose-700 bg-rose-50">
                        Purge Vector Store is irreversible. All semantic embeddings will be lost and must be re-generated by re-processing every file. Only run this if you are intentionally changing the embedding model.
                    </Tip>
                </Section>

                {/* SETTINGS */}
                <Section
                    icon={Settings}
                    accent="bg-violet-600"
                    label="Section Guide"
                    title="Tuning Settings"
                    intro="Settings control the AI retrieval pipeline, chunking strategy, security posture, and system behaviour. Changes take effect immediately for new searches — existing indexed data is unaffected unless you rebuild the index."
                >
                    <Sub icon={SlidersHorizontal}>Search & AI Settings</Sub>
                    <div className="space-y-3">
                        {[
                            { key: 'search_top_k', desc: 'Maximum candidate chunks fetched from MongoDB before scoring. Default 20. Increase to 50 if searches miss relevant documents in a large corpus.' },
                            { key: 'search_chunk_size', desc: 'Target character length for each text chunk at index time. Smaller (500) = precise snippets. Larger (2000) = more context per chunk. Requires re-indexing existing documents to take effect.' },
                            { key: 'search_keyword_enabled', desc: 'Toggle MongoDB full-text keyword search on/off. Leave on for all industrial document types.' },
                            { key: 'search_semantic_enabled', desc: 'Toggle vector similarity search on/off. Requires Python embedding service running on port 8000. Disable if latency is too high.' },
                            { key: 'search_similarity_threshold', desc: 'Minimum cosine similarity score (0.0–1.0) for a vector hit to be included. Default 0.3. Increase to 0.5 to reduce noise; decrease to 0.2 to improve recall on ambiguous queries.' },
                        ].map(s => (
                            <div key={s.key} className="flex items-start gap-4 rounded-xl border border-slate-200 bg-slate-50 px-5 py-4">
                                <code className="text-[11px] font-bold text-violet-700 bg-violet-50 px-2 py-0.5 rounded shrink-0 mt-0.5">{s.key}</code>
                                <p className="text-xs text-slate-600 leading-relaxed">{s.desc}</p>
                            </div>
                        ))}
                    </div>

                    <Sub icon={KeyRound}>Security Settings</Sub>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {[
                            { label: 'Session Duration', tip: 'How long a login token stays valid (hours). Default 24h. Reduce to 4h for stricter compliance environments.' },
                            { label: 'API Rate Limit', tip: 'Maximum search requests per minute per IP. Prevents scraping. Default 60/min — reduce if you suspect abuse.' },
                            { label: 'Admin Password', tip: 'Change via Settings → Security. Must be at least 12 characters. Stored as a bcrypt hash — never stored in plain text.' },
                            { label: 'NGROK / Tunnel', tip: 'If accessing remotely via ngrok, add the tunnel URL to the allowed origins list and restart the backend.' },
                        ].map(m => (
                            <div key={m.label} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                <p className="text-xs font-bold text-slate-800 mb-1">{m.label}</p>
                                <p className="text-xs text-slate-600 leading-relaxed">{m.tip}</p>
                            </div>
                        ))}
                    </div>

                    <Sub icon={RefreshCw}>When to Re-index</Sub>
                    <div className="space-y-3">
                        <Step n="1">You changed <strong>chunk_size</strong> or <strong>chunk_overlap</strong> — existing chunks are the old size. Delete and re-process affected documents to apply new chunking.</Step>
                        <Step n="2">You updated a document's <strong>client or product metadata</strong> — run Rebuild Search Blobs to propagate the change to all its chunks.</Step>
                        <Step n="3">You switched <strong>embedding models</strong> — run Purge Vector Store, then re-process all documents to generate embeddings in the new model's vector space.</Step>
                    </div>

                    <Tip icon={CheckCircle2} color="text-emerald-700 bg-emerald-50">
                        Most day-to-day tuning only requires changing <code className="text-xs bg-emerald-100 px-1 rounded">search_top_k</code> or <code className="text-xs bg-emerald-100 px-1 rounded">search_similarity_threshold</code>. Chunking and embedding changes require re-indexing and should be done during off-hours.
                    </Tip>
                </Section>

                {/* ── Operational Notes ─────────────────────────────────────── */}
                <div className="bg-white rounded-3xl border border-slate-200 shadow-[0_4px_24px_rgba(15,23,42,0.06)] p-8">
                    <div className="flex items-center gap-3 mb-6">
                        <Layers className="w-5 h-5 text-primary" />
                        <h2 className="font-display text-xl font-bold text-slate-950">Operational Quick Reference</h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {[
                            {
                                label: 'Upload Pipeline',
                                icon: Upload,
                                tips: [
                                    'Always tag client + project before uploading',
                                    'Batch uploads via Folder Scanner for 100+ files',
                                    'Duplicate files are automatically skipped',
                                    'Failed files can be re-uploaded after fixing',
                                ]
                            },
                            {
                                label: 'Search Quality',
                                icon: Search,
                                tips: [
                                    'Include size/dimensions for spec searches',
                                    'Use client filter to narrow results',
                                    'Rebuild search blobs after metadata edits',
                                    'Semantic search requires Python service running',
                                ]
                            },
                            {
                                label: 'Security & Admin',
                                icon: ShieldCheck,
                                tips: [
                                    'Change admin password after first login',
                                    'Monitor queue daily for stalled jobs',
                                    'Export activity logs monthly for audit trail',
                                    'Purge vector store only when changing models',
                                ]
                            },
                        ].map(card => (
                            <div key={card.label} className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
                                <div className="flex items-center gap-2 mb-4">
                                    <card.icon className="w-4 h-4 text-primary" />
                                    <p className="text-[10px] font-black uppercase tracking-[0.22em] text-slate-500">{card.label}</p>
                                </div>
                                <ul className="space-y-2">
                                    {card.tips.map(t => (
                                        <li key={t} className="flex items-start gap-2 text-xs text-slate-600">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                                            {t}
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        ))}
                    </div>
                </div>

            </div>
        </div>
    )
}

export default HelpPage
