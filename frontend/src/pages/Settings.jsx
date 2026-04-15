import React, { useState, useEffect } from 'react'
import {
    Settings as SettingsIcon, Shield, Cpu, Search,
    HardDrive, Save, RefreshCcw, Activity, Trash2, ArrowLeft,
    CheckCircle2, AlertCircle, Server, Zap, Layers, Binary,
    Info, AlertTriangle, Eye, EyeOff, ShieldAlert,
    Key, FileText, BarChart3, Sliders, Database, FolderOpen
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { getApiUrl } from '../config/apiConfig'

// ─── Reusable primitives ───────────────────────────────────────────────────────

const Tip = ({ text }) => (
    <div className="group relative inline-flex ml-1.5 cursor-help">
        <Info className="w-3 h-3 text-slate-300 group-hover:text-primary transition-colors" />
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-slate-900 text-white text-[9px] font-semibold rounded-lg opacity-0 group-hover:opacity-100 transition-all pointer-events-none whitespace-nowrap z-50 shadow-xl">
            {text}
            <span className="absolute top-full left-1/2 -translate-x-1/2 -mt-px border-4 border-transparent border-t-slate-900" />
        </div>
    </div>
)

const FieldLabel = ({ children, tip }) => (
    <label className="flex items-center text-[10px] font-black uppercase tracking-widest text-slate-500 mb-2">
        {children}
        {tip && <Tip text={tip} />}
    </label>
)

const Input = ({ className = '', ...props }) => (
    <input
        {...props}
        className={`w-full bg-slate-50 border border-slate-200 px-4 py-3 text-sm text-slate-900 rounded-xl
            focus:border-primary/60 focus:ring-2 focus:ring-primary/10 outline-none font-medium transition-all
            placeholder:text-slate-300 ${className}`}
    />
)

const Select = ({ children, className = '', ...props }) => (
    <select
        {...props}
        className={`w-full bg-slate-50 border border-slate-200 px-4 py-3 text-sm text-slate-900 rounded-xl
            focus:border-primary/60 focus:ring-2 focus:ring-primary/10 outline-none font-medium transition-all cursor-pointer ${className}`}
    >
        {children}
    </select>
)

const Toggle = ({ checked, onChange }) => (
    <label className="relative inline-flex items-center cursor-pointer shrink-0">
        <input type="checkbox" checked={checked} onChange={onChange} className="sr-only peer" />
        <div className="w-11 h-6 bg-slate-200 rounded-full peer
            peer-checked:bg-primary
            after:content-[''] after:absolute after:top-[2px] after:start-[2px]
            after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all
            peer-checked:after:translate-x-5" />
    </label>
)

const SectionCard = ({ children, className = '' }) => (
    <div className={`bg-white border border-slate-100 rounded-2xl p-6 shadow-sm ${className}`}>
        {children}
    </div>
)

const SectionTitle = ({ title, desc }) => (
    <div className="mb-5">
        <h4 className="text-xs font-black uppercase tracking-widest text-slate-800">{title}</h4>
        {desc && <p className="text-[10px] text-slate-400 font-medium mt-0.5 uppercase tracking-wide">{desc}</p>}
    </div>
)

// ─── Sidebar nav config ────────────────────────────────────────────────────────

const TABS = [
    { id: 'general',    label: 'General',    sub: 'Workspace & storage',   icon: Server    },
    { id: 'ai',         label: 'AI Model',   sub: 'Inference & embeddings', icon: Cpu       },
    { id: 'search',     label: 'Search',     sub: 'Retrieval & ranking',    icon: Search    },
    { id: 'processing', label: 'Pipeline',   sub: 'Queue & chunking',       icon: Sliders   },
    { id: 'security',   label: 'Security',   sub: 'Keys & access limits',   icon: Shield    },
    { id: 'danger',     label: 'Danger Zone',sub: 'Irreversible actions',   icon: Trash2    },
]

// ─── Main component ────────────────────────────────────────────────────────────

const SettingsPage = () => {
    const navigate = useNavigate()
    const [activeTab, setActiveTab]           = useState('general')
    const [settings, setSettings]             = useState({})
    const [initialSettings, setInitialSettings] = useState({})
    const [monitoring, setMonitoring]         = useState({})
    const [loading, setLoading]               = useState(true)
    const [saving, setSaving]                 = useState(false)
    const [message, setMessage]               = useState(null)
    const [hasUnsaved, setHasUnsaved]         = useState(false)
    const [showApiKey, setShowApiKey]         = useState(false)
    const [isDangerOpen, setIsDangerOpen]     = useState(false)
    const [dangerAction, setDangerAction]     = useState(null)
    const [confirmInput, setConfirmInput]     = useState('')
    const [executing, setExecuting]           = useState(false)

    // Fetch on mount + refresh monitoring every 15 s
    useEffect(() => {
        fetchSettings()
        const t = setInterval(fetchSettings, 15000)
        return () => clearInterval(t)
    }, [])

    useEffect(() => {
        if (Object.keys(settings).length && Object.keys(initialSettings).length)
            setHasUnsaved(JSON.stringify(settings) !== JSON.stringify(initialSettings))
    }, [settings, initialSettings])

    const fetchSettings = async () => {
        try {
            const res  = await fetch(getApiUrl('/api/settings'))
            const data = await res.json()
            setSettings(data.settings)
            setInitialSettings(data.settings)
            setMonitoring(data.monitoring)
        } catch (e) {
            console.error('Settings fetch error:', e)
        } finally {
            setLoading(false)
        }
    }

    const set = (key, value) => setSettings(prev => ({ ...prev, [key]: value }))

    const saveSettings = async () => {
        setSaving(true)
        setMessage(null)
        try {
            const res = await fetch(getApiUrl('/api/settings'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ settings })
            })
            if (res.ok) {
                setInitialSettings({ ...settings })
                setHasUnsaved(false)
                flash('success', 'Settings saved successfully.')
            } else {
                const e = await res.json()
                flash('error', e.error || 'Save failed.')
            }
        } catch {
            flash('error', 'Network error — save failed.')
        } finally {
            setSaving(false)
        }
    }

    const flash = (type, text) => {
        setMessage({ type, text })
        setTimeout(() => setMessage(null), 3500)
    }

    const openDanger = (action) => { setDangerAction(action); setConfirmInput(''); setIsDangerOpen(true) }

    const executeDanger = async () => {
        if (confirmInput !== 'CONFIRM') return
        const map = {
            reset:        '/api/admin/reset-database',
            delete:       '/api/admin/delete-documents',
            clear_vector: '/api/admin/clear-vector-db',
        }
        setExecuting(true)
        try {
            const res = await fetch(getApiUrl(map[dangerAction]), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password: 'adminpass', confirm: true })
            })
            if (res.ok) {
                setIsDangerOpen(false)
                flash('success', 'Operation completed. Reloading…')
                setTimeout(() => window.location.reload(), 2500)
            } else {
                const e = await res.json()
                flash('error', e.error || 'Operation failed.')
                setIsDangerOpen(false)
            }
        } catch {
            flash('error', 'Network error.')
            setIsDangerOpen(false)
        } finally {
            setExecuting(false)
        }
    }

    const generateApiKey = () => {
        const key = 'vt_' + Array.from(crypto.getRandomValues(new Uint8Array(24)))
            .map(b => b.toString(16).padStart(2, '0')).join('')
        set('security_api_key', key)
        setShowApiKey(true)
    }

    // Allowed file type toggle helper
    const activeTypes = new Set(
        (settings.allowed_file_types || 'PDF,DOCX,DOC,TXT,CSV,XLSX,XLS,PPTX,PPT,DWG,DXF,JPG,JPEG,PNG')
            .split(',').map(t => t.trim().toUpperCase()).filter(Boolean)
    )
    const toggleType = (type) => {
        const cur = new Set(activeTypes)
        cur.has(type) ? cur.delete(type) : cur.add(type)
        set('allowed_file_types', [...cur].join(','))
    }

    if (loading) return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50">
            <div className="flex flex-col items-center gap-3">
                <RefreshCcw className="w-8 h-8 text-primary animate-spin" />
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Loading settings…</p>
            </div>
        </div>
    )

    return (
        <div className="min-h-screen bg-slate-50">
            {/* ── Top bar ── */}
            <div className="bg-white border-b border-slate-100 sticky top-0 z-30 px-8 py-4">
                <div className="max-w-7xl mx-auto flex items-center justify-between">
                    <div className="flex items-center gap-4">
                        <button
                            onClick={() => navigate('/admin')}
                            className="p-2 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition-all"
                        >
                            <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="h-5 w-px bg-slate-200" />
                        <div className="flex items-center gap-2.5">
                            <SettingsIcon className="w-4 h-4 text-primary" />
                            <span className="text-sm font-black uppercase tracking-widest text-slate-900">System Settings</span>
                        </div>
                        {hasUnsaved && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-50 border border-amber-200 rounded-full text-[9px] font-black text-amber-600 uppercase tracking-widest">
                                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                                Unsaved
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-3">
                        {message && (
                            <div className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-[10px] font-black uppercase tracking-wider ${
                                message.type === 'success'
                                    ? 'bg-primary/5 border-primary/20 text-primary'
                                    : 'bg-red-50 border-red-200 text-red-600'
                            }`}>
                                {message.type === 'success'
                                    ? <CheckCircle2 className="w-3.5 h-3.5" />
                                    : <AlertCircle  className="w-3.5 h-3.5" />}
                                {message.text}
                            </div>
                        )}
                        <button
                            onClick={saveSettings}
                            disabled={saving}
                            className="flex items-center gap-2 px-6 py-2.5 bg-primary text-white text-[10px] font-black uppercase tracking-widest rounded-xl
                                hover:bg-primary/90 active:scale-95 transition-all disabled:opacity-50 shadow-sm shadow-primary/20"
                        >
                            {saving ? <RefreshCcw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                            Save Changes
                        </button>
                    </div>
                </div>
            </div>

            {/* ── Body ── */}
            <div className="max-w-7xl mx-auto px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">

                {/* ── Sidebar ── */}
                <div className="lg:col-span-3 space-y-4">
                    {/* Tab nav */}
                    <div className="bg-white border border-slate-100 rounded-2xl overflow-hidden shadow-sm">
                        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">Configuration</p>
                        </div>
                        {TABS.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`w-full flex items-center gap-3.5 px-5 py-4 transition-all relative group border-b border-slate-50 last:border-0 ${
                                    activeTab === tab.id ? 'bg-primary/5' : 'hover:bg-slate-50'
                                }`}
                            >
                                {activeTab === tab.id && (
                                    <span className="absolute left-0 top-0 w-0.5 h-full bg-primary rounded-r" />
                                )}
                                <div className={`p-1.5 rounded-lg transition-all ${
                                    activeTab === tab.id ? 'bg-primary/10 text-primary' : 'bg-slate-100 text-slate-400 group-hover:text-slate-600'
                                }`}>
                                    <tab.icon className="w-3.5 h-3.5" />
                                </div>
                                <div className="text-left">
                                    <p className={`text-[10px] font-black uppercase tracking-widest leading-none ${
                                        activeTab === tab.id ? 'text-primary' : 'text-slate-600'
                                    }`}>{tab.label}</p>
                                    <p className="text-[9px] text-slate-400 font-medium mt-0.5">{tab.sub}</p>
                                </div>
                            </button>
                        ))}
                    </div>

                    {/* Monitoring widget */}
                    <div className="bg-white border border-slate-100 rounded-2xl shadow-sm overflow-hidden">
                        <div className="px-5 py-3.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">System Status</p>
                            <Activity className={`w-3.5 h-3.5 ${monitoring.llmStatus === 'Active' ? 'text-primary animate-pulse' : 'text-slate-300'}`} />
                        </div>
                        <div className="p-5 space-y-3.5">
                            {/* LLM */}
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">LLM Engine</span>
                                <span className={`flex items-center gap-1.5 text-[10px] font-black uppercase ${monitoring.llmStatus === 'Active' ? 'text-primary' : 'text-red-500'}`}>
                                    <span className={`w-1.5 h-1.5 rounded-full ${monitoring.llmStatus === 'Active' ? 'bg-primary animate-pulse' : 'bg-red-400'}`} />
                                    {monitoring.llmStatus || 'Active'}
                                </span>
                            </div>
                            {/* Vector DB */}
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Vector DB</span>
                                <span className="flex items-center gap-1.5 text-[10px] font-black text-primary uppercase">
                                    <span className="w-1.5 h-1.5 rounded-full bg-primary" />
                                    Synced
                                </span>
                            </div>
                            {/* Failed jobs */}
                            <div className="flex items-center justify-between">
                                <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">Failed Jobs</span>
                                <span className={`text-[10px] font-black uppercase ${(monitoring.failedJobsCount || 0) > 0 ? 'text-red-500' : 'text-slate-400'}`}>
                                    {monitoring.failedJobsCount ?? 0}
                                </span>
                            </div>

                            <div className="border-t border-slate-100 pt-3.5 space-y-2.5">
                                {/* Documents */}
                                <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                                        <FileText className="w-3 h-3" /> Documents
                                    </span>
                                    <span className="text-[10px] font-black text-slate-800">{monitoring.documents ?? '—'}</span>
                                </div>
                                {/* Chunks */}
                                <div className="flex items-center justify-between">
                                    <span className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                                        <Database className="w-3 h-3" /> Chunks
                                    </span>
                                    <span className="text-[10px] font-black text-slate-800">{monitoring.chunks ?? '—'}</span>
                                </div>
                            </div>

                            {monitoring.lastScanned && (
                                <div className="border-t border-slate-100 pt-3 flex items-center justify-between text-[9px] text-slate-400 font-medium">
                                    <span className="flex items-center gap-1"><RefreshCcw className="w-2.5 h-2.5" /> Last sync</span>
                                    <span>{new Date(monitoring.lastScanned).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* ── Content panels ── */}
                <div className="lg:col-span-9 space-y-5">

                    {/* ── GENERAL ── */}
                    {activeTab === 'general' && (
                        <div className="space-y-5 animate-fade-in">
                            <div className="mb-2">
                                <h2 className="text-xl font-black uppercase tracking-tighter text-slate-900">General Settings</h2>
                                <p className="text-[10px] text-slate-400 font-medium uppercase tracking-widest mt-0.5">Workspace identity, storage paths, and upload constraints</p>
                            </div>

                            {/* Workspace identity */}
                            <SectionCard>
                                <SectionTitle title="Workspace Identity" desc="Branding and instance configuration" />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <FieldLabel tip="Display name shown across the platform.">Workspace Name</FieldLabel>
                                        <Input value={settings.workspace_name || ''} onChange={e => set('workspace_name', e.target.value)} placeholder="e.g. Vitech Intelligence" />
                                    </div>
                                    <div>
                                        <FieldLabel tip="Absolute server path scanned during bulk ingestion.">
                                            <FolderOpen className="w-3 h-3 mr-1" />
                                            Data Storage Path
                                        </FieldLabel>
                                        <Input value={settings.data_storage_path || ''} onChange={e => set('data_storage_path', e.target.value)} placeholder="e.g. C:/Data/Documents" />
                                    </div>
                                </div>
                            </SectionCard>

                            {/* Upload constraints */}
                            <SectionCard>
                                <SectionTitle title="Upload Constraints" desc="Size limits and automation behaviour" />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-end">
                                    <div>
                                        <FieldLabel tip="Maximum size for a single uploaded file.">Max File Size</FieldLabel>
                                        <div className="relative">
                                            <Input
                                                type="number" min="1" max="500"
                                                value={settings.max_file_size || '100'}
                                                onChange={e => set('max_file_size', e.target.value)}
                                                className="pr-20"
                                            />
                                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[9px] font-black text-slate-400 uppercase pointer-events-none">MB</span>
                                        </div>
                                    </div>
                                    <div className="flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl">
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-slate-800 flex items-center gap-1.5">
                                                <Zap className="w-3.5 h-3.5 text-primary" /> Auto Processing
                                            </p>
                                            <p className="text-[9px] text-slate-400 font-medium mt-0.5">Start ingestion automatically after upload</p>
                                        </div>
                                        <Toggle
                                            checked={settings.auto_process_toggle === 'true'}
                                            onChange={e => set('auto_process_toggle', String(e.target.checked))}
                                        />
                                    </div>
                                </div>
                            </SectionCard>

                            {/* Allowed file types */}
                            <SectionCard>
                                <SectionTitle title="Accepted File Types" desc="Click a badge to enable or disable that extension" />
                                <div className="space-y-4">
                                    {[
                                        { group: 'Text Documents', color: 'blue',  types: ['PDF','DOCX','DOC','TXT','CSV','XLSX','XLS','PPTX','PPT'] },
                                        { group: 'CAD Files',      color: 'amber', types: ['DWG','DXF'] },
                                        { group: 'Images',         color: 'violet',types: ['JPG','JPEG','PNG'] }
                                    ].map(({ group, color, types }) => (
                                        <div key={group} className="flex items-start gap-4">
                                            <span className={`shrink-0 mt-1.5 text-[8px] font-black uppercase tracking-widest w-24 text-right
                                                ${color === 'blue' ? 'text-blue-400' : color === 'amber' ? 'text-amber-500' : 'text-violet-400'}`}>
                                                {group}
                                            </span>
                                            <div className="flex flex-wrap gap-2">
                                                {types.map(type => {
                                                    const on = activeTypes.has(type)
                                                    return (
                                                        <button
                                                            key={type} type="button"
                                                            onClick={() => toggleType(type)}
                                                            className={`px-3 py-1.5 rounded-lg border text-[10px] font-black transition-all flex items-center gap-1.5 ${
                                                                on
                                                                    ? 'bg-primary/10 border-primary/25 text-primary'
                                                                    : 'bg-white border-slate-200 text-slate-400 hover:border-slate-300 hover:text-slate-600'
                                                            }`}
                                                        >
                                                            {on && <CheckCircle2 className="w-3 h-3" />}
                                                            {type}
                                                        </button>
                                                    )
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </SectionCard>
                        </div>
                    )}

                    {/* ── AI MODEL ── */}
                    {activeTab === 'ai' && (
                        <div className="space-y-5 animate-fade-in">
                            <div className="mb-2">
                                <h2 className="text-xl font-black uppercase tracking-tighter text-slate-900">AI Model Settings</h2>
                                <p className="text-[10px] text-slate-400 font-medium uppercase tracking-widest mt-0.5">Inference engine, embedding model, and generation parameters</p>
                            </div>

                            {/* Model configuration */}
                            <SectionCard>
                                <SectionTitle title="Model Configuration" desc="Inference engine and vector embedding backend" />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <FieldLabel tip="Local LLM runs on your hardware. API model uses an external provider.">Model Type</FieldLabel>
                                        <Select value={settings.ai_model_type || 'Local LLM'} onChange={e => set('ai_model_type', e.target.value)}>
                                            <option value="Local LLM">Local LLM (Ollama — Private)</option>
                                            <option value="API Model">API Model (OpenAI / Claude)</option>
                                        </Select>
                                    </div>
                                    <div>
                                        <FieldLabel tip="The embedding model used to vectorise and index documents.">Embedding Model</FieldLabel>
                                        <Select value={settings.embedding_model || 'bge-large-en'} onChange={e => set('embedding_model', e.target.value)}>
                                            <option value="bge-large-en">BGE Large EN (768D — Default)</option>
                                            <option value="text-embedding-3-small">OpenAI 3-Small (1536D)</option>
                                            <option value="text-embedding-3-large">OpenAI 3-Large (3072D)</option>
                                        </Select>
                                    </div>
                                    {settings.ai_model_type === 'API Model' && (
                                        <div className="md:col-span-2">
                                            <FieldLabel tip="Base URL for the external model API.">API Endpoint</FieldLabel>
                                            <Input
                                                value={settings.ai_api_endpoint || ''}
                                                onChange={e => set('ai_api_endpoint', e.target.value)}
                                                placeholder="https://api.openai.com/v1"
                                            />
                                        </div>
                                    )}
                                </div>
                            </SectionCard>

                            {/* Response mode */}
                            <SectionCard>
                                <SectionTitle title="Response Behaviour" desc="Tone and factual adherence of generated answers" />
                                <div className="grid grid-cols-3 gap-4">
                                    {[
                                        { mode: 'Precise',  desc: 'Strict facts, low creativity',  temp: '0.1–0.3' },
                                        { mode: 'Balanced', desc: 'Good mix of accuracy and flow',  temp: '0.5–0.7' },
                                        { mode: 'Creative', desc: 'More diverse, expressive output', temp: '0.8–1.0' },
                                    ].map(({ mode, desc, temp }) => {
                                        const active = settings.ai_response_mode === mode
                                        return (
                                            <button
                                                key={mode} type="button"
                                                onClick={() => set('ai_response_mode', mode)}
                                                className={`p-4 rounded-xl border-2 transition-all text-left ${
                                                    active
                                                        ? 'border-primary bg-primary/5'
                                                        : 'border-slate-100 bg-white hover:border-slate-200'
                                                }`}
                                            >
                                                <div className={`w-2 h-2 rounded-full mb-3 ${active ? 'bg-primary' : 'bg-slate-200'}`} />
                                                <p className={`text-[10px] font-black uppercase tracking-widest ${active ? 'text-primary' : 'text-slate-500'}`}>{mode}</p>
                                                <p className="text-[9px] text-slate-400 font-medium mt-1 leading-relaxed">{desc}</p>
                                                <p className={`text-[9px] font-black mt-2 ${active ? 'text-primary/60' : 'text-slate-300'}`}>Temp {temp}</p>
                                            </button>
                                        )
                                    })}
                                </div>
                            </SectionCard>

                            {/* Generation parameters */}
                            <SectionCard>
                                <SectionTitle title="Generation Parameters" desc="Token budget and randomness controls" />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center">
                                            <FieldLabel tip="Higher = more random responses. Lower = more deterministic.">Temperature</FieldLabel>
                                            <span className="text-sm font-black text-primary tabular-nums">{settings.ai_temperature || '0.7'}</span>
                                        </div>
                                        <input
                                            type="range" min="0" max="1" step="0.1"
                                            value={settings.ai_temperature || 0.7}
                                            onChange={e => set('ai_temperature', e.target.value)}
                                            className="w-full h-1.5 bg-slate-100 rounded-full appearance-none cursor-pointer accent-primary"
                                        />
                                        <div className="flex justify-between text-[8px] font-bold text-slate-400 uppercase">
                                            <span>Precise</span><span>Balanced</span><span>Creative</span>
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        <div className="flex justify-between items-center">
                                            <FieldLabel tip="Maximum number of tokens in a single generated response.">Max Tokens</FieldLabel>
                                            <span className="text-sm font-black text-primary tabular-nums">{settings.ai_max_tokens || '2048'}</span>
                                        </div>
                                        <input
                                            type="range" min="128" max="8192" step="128"
                                            value={settings.ai_max_tokens || 2048}
                                            onChange={e => set('ai_max_tokens', e.target.value)}
                                            className="w-full h-1.5 bg-slate-100 rounded-full appearance-none cursor-pointer accent-primary"
                                        />
                                        <div className="flex justify-between text-[8px] font-bold text-slate-400 uppercase">
                                            <span>128</span><span>4096</span><span>8192</span>
                                        </div>
                                    </div>
                                </div>
                            </SectionCard>
                        </div>
                    )}

                    {/* ── SEARCH ── */}
                    {activeTab === 'search' && (
                        <div className="space-y-5 animate-fade-in">
                            <div className="mb-2">
                                <h2 className="text-xl font-black uppercase tracking-tighter text-slate-900">Search & Retrieval</h2>
                                <p className="text-[10px] text-slate-400 font-medium uppercase tracking-widest mt-0.5">Precision, ranking strategy, and chunking parameters</p>
                            </div>

                            {/* Retrieval params */}
                            <SectionCard>
                                <SectionTitle title="Retrieval Parameters" desc="How many results to fetch and how relevant they must be" />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <FieldLabel tip="Number of top-scoring chunks passed to the model as context.">Top-K Results</FieldLabel>
                                        <Input type="number" min="1" max="50" value={settings.search_top_k || '5'} onChange={e => set('search_top_k', e.target.value)} />
                                    </div>
                                    <div>
                                        <FieldLabel tip="Minimum similarity score (0–1) for a result to qualify.">Similarity Threshold</FieldLabel>
                                        <div className="flex items-center gap-4 bg-slate-50 border border-slate-200 px-4 py-3 rounded-xl">
                                            <input
                                                type="range" min="0" max="1" step="0.01"
                                                value={settings.search_similarity_threshold || 0.7}
                                                onChange={e => set('search_similarity_threshold', e.target.value)}
                                                className="flex-1 h-1.5 bg-slate-200 rounded-full appearance-none cursor-pointer accent-primary"
                                            />
                                            <span className="text-sm font-black text-slate-900 w-10 text-right tabular-nums">
                                                {settings.search_similarity_threshold || '0.70'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </SectionCard>

                            {/* Chunking */}
                            <SectionCard>
                                <SectionTitle title="Chunking Strategy" desc="How documents are split into indexed fragments" />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <FieldLabel tip="Target character length per chunk. Larger chunks hold more context.">Chunk Size (chars)</FieldLabel>
                                        <Input type="number" min="100" max="5000" value={settings.chunk_size || '500'} onChange={e => set('chunk_size', e.target.value)} />
                                    </div>
                                    <div>
                                        <FieldLabel tip="Characters shared between adjacent chunks to preserve sentence boundaries.">Chunk Overlap (chars)</FieldLabel>
                                        <Input type="number" min="0" max="500" value={settings.chunk_overlap || '50'} onChange={e => set('chunk_overlap', e.target.value)} />
                                    </div>
                                </div>
                            </SectionCard>

                            {/* Search modes */}
                            <SectionCard>
                                <SectionTitle title="Search Modes" desc="Enable one or more retrieval strategies" />
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    {[
                                        { id: 'search_semantic_enabled', label: 'Semantic',  icon: Cpu,    desc: 'Vector-based meaning match' },
                                        { id: 'search_keyword_enabled',  label: 'Keyword',   icon: Binary, desc: 'Exact term matching' },
                                        { id: 'hybrid_toggle',           label: 'Hybrid',    icon: Zap,    desc: 'Combines both strategies' },
                                    ].map(m => {
                                        const on = settings[m.id] === 'true'
                                        return (
                                            <label key={m.id} className={`flex items-center gap-4 p-4 rounded-xl border-2 cursor-pointer transition-all ${
                                                on ? 'border-primary bg-primary/5' : 'border-slate-100 bg-white hover:border-slate-200'
                                            }`}>
                                                <div className={`p-2.5 rounded-xl transition-all ${on ? 'bg-primary text-white' : 'bg-slate-100 text-slate-400'}`}>
                                                    <m.icon className="w-4 h-4" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className={`text-[10px] font-black uppercase tracking-widest ${on ? 'text-primary' : 'text-slate-600'}`}>{m.label}</p>
                                                    <p className="text-[9px] text-slate-400 font-medium mt-0.5">{m.desc}</p>
                                                </div>
                                                <input type="checkbox" checked={on} onChange={e => set(m.id, String(e.target.checked))} className="sr-only" />
                                                <Toggle checked={on} onChange={e => set(m.id, String(e.target.checked))} />
                                            </label>
                                        )
                                    })}
                                </div>
                            </SectionCard>
                        </div>
                    )}

                    {/* ── PROCESSING ── */}
                    {activeTab === 'processing' && (
                        <div className="space-y-5 animate-fade-in">
                            <div className="mb-2">
                                <h2 className="text-xl font-black uppercase tracking-tighter text-slate-900">Processing Pipeline</h2>
                                <p className="text-[10px] text-slate-400 font-medium uppercase tracking-widest mt-0.5">Queue concurrency, batch configuration, and ingestion behaviour</p>
                            </div>

                            <SectionCard>
                                <SectionTitle title="Queue Configuration" desc="Throughput and re-ingestion strategy" />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <FieldLabel tip="Number of document chunks processed per embedding batch.">Embedding Batch Size</FieldLabel>
                                        <Input type="number" min="1" max="200" value={settings.batch_size || '10'} onChange={e => set('batch_size', e.target.value)} />
                                    </div>
                                    <div>
                                        <FieldLabel tip="Whether to reprocess all files or only newly added ones on a re-scan.">Reprocess Strategy</FieldLabel>
                                        <Select value={settings.processing_reprocess_strategy || 'New Documents Only'} onChange={e => set('processing_reprocess_strategy', e.target.value)}>
                                            <option value="New Documents Only">New Documents Only</option>
                                            <option value="All Documents">All Documents (Full Refresh)</option>
                                        </Select>
                                    </div>
                                </div>
                            </SectionCard>

                            <SectionCard>
                                <SectionTitle title="Pipeline Controls" desc="Feature flags for ingestion sub-systems" />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {[
                                        { id: 'processing_auto_chunking', label: 'Auto Chunking',   icon: Layers,     desc: 'Automatically split documents into indexed fragments on ingestion.' },
                                        { id: 'processing_queue_enabled', label: 'Background Queue', icon: HardDrive,  desc: 'Process uploads asynchronously so the UI stays responsive.' },
                                    ].map(item => {
                                        const on = settings[item.id] === 'true'
                                        return (
                                            <div key={item.id} className={`flex items-start gap-4 p-5 rounded-xl border-2 transition-all ${
                                                on ? 'border-primary/20 bg-primary/5' : 'border-slate-100 bg-white'
                                            }`}>
                                                <div className={`p-2.5 rounded-xl shrink-0 ${on ? 'bg-primary/15 text-primary' : 'bg-slate-100 text-slate-400'}`}>
                                                    <item.icon className="w-4 h-4" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className={`text-[10px] font-black uppercase tracking-widest ${on ? 'text-slate-900' : 'text-slate-500'}`}>{item.label}</p>
                                                    <p className="text-[9px] text-slate-400 font-medium mt-1 leading-relaxed">{item.desc}</p>
                                                </div>
                                                <Toggle checked={on} onChange={e => set(item.id, String(e.target.checked))} />
                                            </div>
                                        )
                                    })}
                                </div>
                            </SectionCard>
                        </div>
                    )}

                    {/* ── SECURITY ── */}
                    {activeTab === 'security' && (
                        <div className="space-y-5 animate-fade-in">
                            <div className="mb-2">
                                <h2 className="text-xl font-black uppercase tracking-tighter text-slate-900">Security & Access</h2>
                                <p className="text-[10px] text-slate-400 font-medium uppercase tracking-widest mt-0.5">Authentication, rate limiting, and data governance</p>
                            </div>

                            {/* Access control */}
                            <SectionCard>
                                <SectionTitle title="Access Control" desc="Require authorisation for destructive admin operations" />
                                <div className={`flex items-center gap-5 p-4 rounded-xl border-2 transition-all ${
                                    settings.security_admin_access_enabled === 'true'
                                        ? 'border-primary/20 bg-primary/5'
                                        : 'border-slate-100 bg-slate-50'
                                }`}>
                                    <div className={`p-3 rounded-xl transition-all ${
                                        settings.security_admin_access_enabled === 'true'
                                            ? 'bg-primary/15 text-primary'
                                            : 'bg-white border border-slate-200 text-slate-400'
                                    }`}>
                                        <ShieldAlert className="w-5 h-5" />
                                    </div>
                                    <div className="flex-1">
                                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-800">Admin Operations Filter</p>
                                        <p className="text-[9px] text-slate-400 font-medium mt-0.5">Restrict high-risk actions to verified admin sessions only.</p>
                                    </div>
                                    <Toggle
                                        checked={settings.security_admin_access_enabled === 'true'}
                                        onChange={e => set('security_admin_access_enabled', String(e.target.checked))}
                                    />
                                </div>
                            </SectionCard>

                            {/* Authentication */}
                            <SectionCard>
                                <SectionTitle title="Authentication" desc="API key and request rate control" />
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <FieldLabel tip="Used to authenticate backend API requests.">
                                            <Key className="w-3 h-3 mr-1" /> Master API Key
                                        </FieldLabel>
                                        <div className="relative">
                                            <Input
                                                type={showApiKey ? 'text' : 'password'}
                                                value={settings.security_api_key || ''}
                                                onChange={e => set('security_api_key', e.target.value)}
                                                placeholder="vt_…"
                                                className="pr-10"
                                            />
                                            {showApiKey
                                                ? <EyeOff onClick={() => setShowApiKey(false)} className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary cursor-pointer" />
                                                : <Eye    onClick={() => setShowApiKey(true)}  className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 cursor-pointer hover:text-slate-500" />
                                            }
                                        </div>
                                        <button
                                            type="button" onClick={generateApiKey}
                                            className="mt-2 text-[9px] font-black text-primary uppercase tracking-widest hover:underline"
                                        >
                                            + Generate new key
                                        </button>
                                    </div>
                                    <div>
                                        <FieldLabel tip="Max API requests allowed per minute per IP address.">Rate Limit (req / min)</FieldLabel>
                                        <Input type="number" min="1" max="1000" value={settings.security_rate_limit || '60'} onChange={e => set('security_rate_limit', e.target.value)} />
                                    </div>
                                </div>
                            </SectionCard>

                            {/* Data governance */}
                            <SectionCard>
                                <SectionTitle title="Data Governance" desc="Log retention policy" />
                                <div className="max-w-sm">
                                    <FieldLabel tip="Number of days search logs and analytics are kept before auto-deletion.">Data Retention (days)</FieldLabel>
                                    <Input type="number" min="1" max="3650" value={settings.security_data_retention || '365'} onChange={e => set('security_data_retention', e.target.value)} />
                                    <p className="text-[9px] text-slate-400 font-medium mt-2">
                                        Logs older than <strong className="text-slate-600">{settings.security_data_retention || 365} days</strong> will be automatically purged.
                                    </p>
                                </div>
                            </SectionCard>
                        </div>
                    )}

                    {/* ── DANGER ZONE ── */}
                    {activeTab === 'danger' && (
                        <div className="space-y-5 animate-fade-in">
                            <div className="mb-2">
                                <h2 className="text-xl font-black uppercase tracking-tighter text-red-600">Danger Zone</h2>
                                <p className="text-[10px] text-slate-400 font-medium uppercase tracking-widest mt-0.5">Irreversible system-wide operations — cannot be undone</p>
                            </div>

                            {/* Warning banner */}
                            <div className="flex items-start gap-4 p-4 bg-amber-50 border border-amber-200 rounded-2xl">
                                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                                <div>
                                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-700">Caution</p>
                                    <p className="text-[10px] text-amber-600 font-medium mt-0.5 leading-relaxed">
                                        These actions bypass standard safety protocols. Ensure all critical data is backed up before proceeding. Data recovery is not possible once executed.
                                    </p>
                                </div>
                            </div>

                            {/* Action cards */}
                            <div className="space-y-3">
                                {[
                                    {
                                        id: 'reset',
                                        label: 'Full System Reset',
                                        desc: 'Purges all documents, vector embeddings, and processing history. Returns the system to a clean state.',
                                        consequence: 'All indexed data will be permanently deleted.',
                                        icon: ShieldAlert,
                                        severe: true
                                    },
                                    {
                                        id: 'delete',
                                        label: 'Delete All Documents',
                                        desc: 'Removes all document records and metadata from the database while preserving vector embeddings.',
                                        consequence: 'Document registry will be wiped.',
                                        icon: Trash2,
                                        severe: false
                                    },
                                    {
                                        id: 'clear_vector',
                                        label: 'Clear Vector Embeddings',
                                        desc: 'Wipes all neural embeddings and chunk data. Document metadata is preserved. Re-indexing will be required.',
                                        consequence: 'All semantic search data will be lost.',
                                        icon: Layers,
                                        severe: false
                                    },
                                ].map(action => (
                                    <SectionCard key={action.id} className={action.severe ? 'border-red-100' : ''}>
                                        <div className="flex items-center gap-5">
                                            <div className={`p-3 rounded-xl shrink-0 ${action.severe ? 'bg-red-50 text-red-500' : 'bg-slate-100 text-slate-500'}`}>
                                                <action.icon className="w-5 h-5" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-black uppercase tracking-tighter text-slate-900">{action.label}</p>
                                                <p className="text-[10px] text-slate-500 font-medium mt-0.5 leading-relaxed">{action.desc}</p>
                                                <p className={`text-[9px] font-black uppercase tracking-widest mt-1.5 ${action.severe ? 'text-red-500' : 'text-slate-400'}`}>
                                                    ⚠ {action.consequence}
                                                </p>
                                            </div>
                                            <button
                                                onClick={() => openDanger(action.id)}
                                                className={`shrink-0 px-6 py-2.5 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${
                                                    action.severe
                                                        ? 'bg-red-500 text-white hover:bg-red-600 shadow-sm shadow-red-200'
                                                        : 'bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-red-500'
                                                }`}
                                            >
                                                Execute
                                            </button>
                                        </div>
                                    </SectionCard>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* ── Danger confirmation modal ── */}
            {isDangerOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
                    <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setIsDangerOpen(false)} />
                    <div className="relative w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl border border-slate-100">
                        <div className="flex flex-col items-center text-center mb-8">
                            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mb-4 border border-red-100">
                                <ShieldAlert className="w-8 h-8" />
                            </div>
                            <h3 className="text-xl font-black uppercase tracking-tighter text-slate-900 mb-2">Confirm Action</h3>
                            <p className="text-[10px] text-slate-500 font-semibold uppercase tracking-widest leading-relaxed">
                                Type <span className="text-red-500 font-black">CONFIRM</span> to authorise this irreversible operation.
                            </p>
                        </div>
                        <input
                            autoFocus
                            value={confirmInput}
                            onChange={e => setConfirmInput(e.target.value.toUpperCase())}
                            placeholder="Type CONFIRM"
                            className="w-full bg-slate-50 border-2 border-slate-200 focus:border-red-400 focus:ring-4 focus:ring-red-50 px-4 py-3.5 text-center text-lg font-black text-slate-900 rounded-xl outline-none tracking-widest transition-all mb-5"
                        />
                        <div className="flex gap-3">
                            <button
                                onClick={() => setIsDangerOpen(false)}
                                className="flex-1 py-3 text-[10px] font-black text-slate-500 uppercase tracking-widest bg-slate-100 hover:bg-slate-200 rounded-xl transition-all"
                            >
                                Cancel
                            </button>
                            <button
                                disabled={confirmInput !== 'CONFIRM' || executing}
                                onClick={executeDanger}
                                className="flex-1 py-3 text-[10px] font-black uppercase tracking-widest rounded-xl transition-all flex items-center justify-center gap-2
                                    bg-red-500 text-white hover:bg-red-600 disabled:bg-slate-100 disabled:text-slate-300 disabled:cursor-not-allowed shadow-sm shadow-red-200"
                            >
                                {executing ? <RefreshCcw className="w-3.5 h-3.5 animate-spin" /> : null}
                                {executing ? 'Executing…' : 'Proceed'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default SettingsPage
