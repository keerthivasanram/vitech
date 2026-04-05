import React, { useState, useEffect, useRef } from 'react'
import {
    Settings as SettingsIcon,
    Shield,
    Cpu,
    Search,
    Database,
    HardDrive,
    Save,
    RefreshCcw,
    Activity,
    Trash2,
    Lock,
    Users,
    ArrowLeft,
    CheckCircle2,
    AlertCircle,
    Server,
    Zap,
    Scale,
    Layers,
    Binary,
    ChevronRight,
    Info,
    AlertTriangle,
    Eye,
    ShieldAlert
} from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { getApiUrl } from '../config/apiConfig'

const TabButton = ({ id, label, icon: Icon, active, onClick }) => (
    <button
        onClick={() => onClick(id)}
        className={`w-full flex items-center gap-4 px-6 py-4 transition-all relative group ${
            active 
            ? 'bg-primary/5' 
            : 'hover:bg-slate-50'
        }`}
    >
        {active && <div className="absolute left-0 top-0 w-1 h-full bg-primary" />}
        <Icon className={`w-5 h-5 ${active ? 'text-primary' : 'text-slate-400 group-hover:text-slate-600 transition-colors'}`} />
        <span className={`text-[10px] font-black uppercase tracking-[0.2em] transition-colors ${active ? 'text-primary' : 'text-slate-500 group-hover:text-slate-700'}`}>{label}</span>
        {active && <ChevronRight className="w-4 h-4 ml-auto animate-pulse text-primary" />}
    </button>
)

const Tooltip = ({ text }) => (
    <div className="group relative inline-block ml-2 cursor-help">
        <Info className="w-3 h-3 text-slate-300 group-hover:text-primary transition-colors" />
        <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-slate-900 text-white text-[9px] font-black uppercase tracking-widest rounded-lg opacity-0 group-hover:opacity-100 transition-all pointer-events-none whitespace-nowrap z-50 shadow-xl border border-slate-700">
            {text}
            <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-slate-900" />
        </div>
    </div>
)

const SettingsPage = () => {
    const navigate = useNavigate()
    const [activeTab, setActiveTab] = useState('general')
    const [settings, setSettings] = useState({})
    const [initialSettings, setInitialSettings] = useState({}) // For tracking unsaved changes
    const [monitoring, setMonitoring] = useState({})
    const [loading, setLoading] = useState(true)
    const [saving, setSaving] = useState(false)
    const [message, setMessage] = useState(null)
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)

    useEffect(() => {
        fetchSettings()
    }, [])

    useEffect(() => {
        if (Object.keys(settings).length > 0 && Object.keys(initialSettings).length > 0) {
            const changed = JSON.stringify(settings) !== JSON.stringify(initialSettings)
            setHasUnsavedChanges(changed)
        }
    }, [settings, initialSettings])

    const fetchSettings = async () => {
        try {
            const response = await fetch(getApiUrl('/api/settings'))
            const data = await response.json()
            setSettings(data.settings)
            setInitialSettings(data.settings)
            setMonitoring(data.monitoring)
        } catch (err) {
            console.error('Fetch fail:', err)
        } finally {
            setLoading(false)
        }
    }

    const handleUpdate = (key, value) => {
        setSettings(prev => ({ ...prev, [key]: value }))
    }

    const saveSettings = async () => {
        setSaving(true)
        setMessage(null)
        try {
            const response = await fetch(getApiUrl('/api/settings'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ settings })
            })
            if (response.ok) {
                setInitialSettings(settings) // Sync for unsaved changes tracking
                setHasUnsavedChanges(false)
                setMessage({ type: 'success', text: 'Neural parameters synchronized successfully.' })
                setTimeout(() => setMessage(null), 3000)
            } else {
                const errorData = await response.json();
                setMessage({ type: 'error', text: `Synchronization failure: ${errorData.error || 'Unknown error'}` })
            }
        } catch (err) {
            console.error('Save error:', err)
            setMessage({ type: 'error', text: 'Synchronization failure: Link interrupted.' })
        } finally {
            setSaving(false)
        }
    }

    const [confirmInput, setConfirmInput] = useState('')
    const [isDangerModalOpen, setIsDangerModalOpen] = useState(false)
    const [dangerAction, setDangerAction] = useState(null)

    const handleDangerTrigger = (action) => {
        setDangerAction(action)
        setIsDangerModalOpen(true)
        setConfirmInput('')
    }

    const executeDangerAction = async () => {
        if (confirmInput !== 'CONFIRM') return

        try {
            setLoading(true)
            let endpoint = '';
            let body = {};

            switch (dangerAction) {
                case 'reset':
                    endpoint = '/api/admin/reset-database';
                    body = { password: 'adminpass' }; // Placeholder, in a real app this would be prompted
                    break;
                case 'delete':
                    endpoint = '/api/admin/delete-documents';
                    body = { password: 'adminpass' }; // Placeholder
                    break;
                case 'clear_vector':
                    endpoint = '/api/admin/clear-vector-db';
                    body = { password: 'adminpass' }; // Placeholder
                    break;
                default:
                    throw new Error('Unknown danger action');
            }
            
            const response = await fetch(getApiUrl(endpoint), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body)
            })

            if (response.ok) {
                setMessage({ type: 'success', text: 'Nuclear Operation Successful. System Purged.' });
                setTimeout(() => {
                    setMessage(null);
                    window.location.reload(); // Reload to reflect changes
                }, 3000);
            } else {
                const errorData = await response.json();
                setMessage({ type: 'error', text: `Authorization Failure: ${errorData.error || 'Operation Aborted.'}` });
                setTimeout(() => setMessage(null), 3000);
            }
        } catch (err) {
            console.error('Danger action error:', err);
            setMessage({ type: 'error', text: 'Protocol Error. Execution Terminated.' });
            setTimeout(() => setMessage(null), 3000);
        } finally {
            setLoading(false)
            setIsDangerModalOpen(false)
        }
    }

    if (loading) return (
        <div className="min-h-screen flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
                <RefreshCcw className="w-12 h-12 text-primary animate-spin" />
                <p className="text-[10px] font-black text-primary uppercase tracking-[0.4em]">Deciphering System State...</p>
            </div>
        </div>
    )

    return (
        <div className="max-w-7xl mx-auto py-12 px-6 animate-page-in">
            {/* Top Bar */}
            <div className="flex items-center justify-between mb-16">
                <div className="flex items-center gap-6">
                    <div className="w-16 h-16 bg-primary/10 flex items-center justify-center rounded-2xl border border-primary/20 shadow-sm relative overflow-hidden group">
                        <div className="absolute inset-0 bg-primary/5 group-hover:scale-150 transition-transform duration-700 rounded-full blur-xl" />
                        <SettingsIcon className="w-8 h-8 text-primary relative z-10 group-hover:rotate-90 transition-transform duration-700" />
                    </div>
                    <div>
                        <h1 className="text-4xl font-black text-slate-900 tracking-tighter uppercase italic">System Configuration</h1>
                        <p className="text-[10px] text-primary font-black tracking-widest uppercase mt-1">Control AI behavior, data processing, and system settings</p>
                    </div>
                </div>
                <div className="flex items-center gap-4">
                    {message && (
                        <div className={`flex items-center gap-2 px-6 py-3 rounded-xl border shadow-sm animate-scale-in ${
                            message.type === 'success' ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-red-50 border-red-200 text-red-500'
                        }`}>
                            {message.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                            <span className="text-[10px] font-black uppercase tracking-widest">{message.text}</span>
                        </div>
                    )}
                    <button 
                        onClick={() => navigate('/admin')}
                        className="group flex items-center gap-2 px-6 py-4 bg-white border border-slate-200 hover:bg-slate-50 hover:border-slate-300 text-slate-500 hover:text-slate-900 shadow-sm transition-all rounded-xl"
                    >
                        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                        <span className="text-[10px] font-black uppercase tracking-widest">Exit Interface</span>
                    </button>
                    <button 
                        onClick={saveSettings}
                        disabled={saving}
                        className="flex items-center gap-2 px-10 py-4 bg-primary text-white text-[10px] font-black uppercase tracking-[0.3em] rounded-xl shadow-sm hover:bg-primary-hover hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
                    >
                        {saving ? <RefreshCcw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        Commit Changes
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                {/* Navigation Sidebar */}
                <div className="lg:col-span-3 space-y-4">
                    <div className="premium-card overflow-hidden bg-white border border-slate-200 shadow-sm">
                        <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                            <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest italic">Configuration Subnets</p>
                            {hasUnsavedChanges && (
                                <div className="flex items-center gap-1.5 bg-amber-500/10 px-2 py-0.5 rounded-full">
                                    <div className="w-1 h-1 bg-amber-500 rounded-full animate-pulse" />
                                    <span className="text-[7px] font-black text-amber-600 uppercase tracking-widest">Modified</span>
                                </div>
                            )}
                        </div>
                        <TabButton id="general" label="General Settings" icon={Server} active={activeTab === 'general'} onClick={setActiveTab} />
                        <TabButton id="ai" label="AI Model Settings" icon={Cpu} active={activeTab === 'ai'} onClick={setActiveTab} />
                        <TabButton id="search" label="Search & Retrieval" icon={Search} active={activeTab === 'search'} onClick={setActiveTab} />
                        <TabButton id="processing" label="Processing Pipeline" icon={Binary} active={activeTab === 'processing'} onClick={setActiveTab} />
                        <TabButton id="security" label="Security & Access" icon={Shield} active={activeTab === 'security'} onClick={setActiveTab} />
                        <TabButton id="danger" label="Danger Zone" icon={Trash2} active={activeTab === 'danger'} onClick={setActiveTab} />
                    </div>

                    {/* Monitoring HUD */}
                    <div className="premium-card p-6 bg-slate-100/50 border border-slate-200 shadow-sm relative overflow-hidden group">
                        <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 -mr-12 -mt-12 rounded-full blur-2xl group-hover:bg-primary/10 transition-colors duration-700" />
                        <div className="flex items-center justify-between mb-6 relative z-10">
                            <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-widest italic">System Vitality</h4>
                            <Activity className={`w-4 h-4 ${monitoring.llmStatus === 'Active' ? 'text-primary animate-pulse' : 'text-slate-300'}`} />
                        </div>
                        <div className="space-y-4 relative z-10">
                            <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest">
                                <span className="text-slate-500">LLM Status</span>
                                <span className={monitoring.llmStatus === 'Active' ? 'text-primary' : 'text-red-500'}>
                                    {monitoring.llmStatus || 'Active'}
                                </span>
                            </div>
                            <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest">
                                <span className="text-slate-500">Vector DB</span>
                                <span className="text-primary">Synced</span>
                            </div>
                            <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest">
                                <span className="text-slate-500">Failed Jobs</span>
                                <span className={monitoring.failedJobsCount > 0 ? 'text-red-500' : 'text-slate-900'}>
                                    {monitoring.failedJobsCount || 0}
                                </span>
                            </div>
                            
                            <div className="pt-4 border-t border-slate-200">
                                <p className="text-[8px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-2">Inventory Depth</p>
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest text-slate-700">
                                        <span>Registry Assets</span>
                                        <span>{monitoring.documents}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-[9px] font-black uppercase tracking-widest text-slate-700">
                                        <span>Neural Chunks</span>
                                        <span>{monitoring.chunks}</span>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-4 border-t border-slate-200 flex justify-between items-center text-[9px] font-black uppercase tracking-widest text-primary">
                                <span className="flex items-center gap-1.5">
                                    <RefreshCcw className="w-3 h-3" /> Last Sync
                                </span>
                                <span>{new Date(monitoring.lastScanned).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Content Area */}
                <div className="lg:col-span-9">
                    <div className="premium-card p-10 min-h-[500px] bg-white border border-slate-200 shadow-sm relative overflow-hidden">
                        <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 -mr-32 -mt-32 rounded-full blur-3xl opacity-50" />
                        
                        {activeTab === 'general' && (
                            <div className="space-y-10 animate-scale-in relative z-10">
                                <div>
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-2xl font-black text-slate-800 uppercase tracking-tighter">General Settings</h3>
                                        <div className="px-2 py-0.5 bg-slate-100 text-[8px] font-black text-slate-500 rounded uppercase tracking-widest">Base Layer</div>
                                    </div>
                                    <p className="text-slate-500 text-xs font-medium uppercase tracking-widest italic leading-none">Global branding and infrastructure defaults</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Workspace Name
                                            <Tooltip text="The display name for your enterprise instance." />
                                        </label>
                                        <input 
                                            value={settings.workspace_name || ''} onChange={(e) => handleUpdate('workspace_name', e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none uppercase font-bold tracking-tight shadow-sm" 
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Data Storage Path
                                            <Tooltip text="Absolute server path where physical document assets are indexed." />
                                        </label>
                                        <input 
                                            value={settings.data_storage_path || ''} onChange={(e) => handleUpdate('data_storage_path', e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none font-bold tracking-tight italic shadow-sm" 
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Max File Size (MB)
                                            <Tooltip text="Maximum allowed payload size for a single document ingestion." />
                                        </label>
                                        <div className="relative">
                                            <input 
                                                type="number"
                                                value={settings.max_file_size || ''} onChange={(e) => handleUpdate('max_file_size', e.target.value)}
                                                className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none font-bold tracking-tight shadow-sm" 
                                            />
                                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[9px] font-black text-slate-400 uppercase">Megabytes</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-col justify-end pb-1">
                                        <label className="flex items-center gap-4 p-4 bg-slate-50 border border-slate-200 shadow-sm rounded-2xl cursor-pointer hover:border-primary/40 hover:bg-white transition-all group h-full">
                                            <div className={`p-2.5 rounded-xl transition-all ${settings.auto_process_toggle === 'true' ? 'bg-primary/20 text-primary' : 'bg-white border border-slate-200 text-slate-400'}`}>
                                                <Zap className="w-4 h-4" />
                                            </div>
                                            <div>
                                                <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest flex items-center">
                                                    Auto Processing
                                                    <Tooltip text="If enabled, processing begins automatically after upload is complete." />
                                                </p>
                                                <p className="text-[8px] text-slate-500 font-bold uppercase mt-0.5">Automated workflow</p>
                                            </div>
                                            <div className="ml-auto relative inline-flex items-center cursor-pointer">
                                                <input 
                                                    type="checkbox" 
                                                    checked={settings.auto_process_toggle === 'true'} 
                                                    onChange={(e) => handleUpdate('auto_process_toggle', String(e.target.checked))}
                                                    className="sr-only peer" 
                                                />
                                                <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                                            </div>
                                        </label>
                                    </div>
                                </div>
                                
                                <div className="space-y-4">
                                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                        Allowed File Types
                                        <Tooltip text="Restricts the uploader to these specific file extensions." />
                                    </label>
                                    <div className="flex flex-wrap gap-3">
                                        {['PDF', 'DOCX', 'TXT', 'CSV', 'XLSX'].map(type => (
                                            <div key={type} className="px-4 py-2 bg-primary/10 border border-primary/20 text-[10px] font-black text-primary rounded-lg shadow-sm flex items-center gap-2">
                                                <CheckCircle2 className="w-3 h-3" />
                                                {type}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'ai' && (
                            <div className="space-y-10 animate-scale-in relative z-10">
                                <div>
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-2xl font-black text-slate-800 uppercase tracking-tighter">AI Model Settings</h3>
                                        <div className="px-2 py-0.5 bg-primary/10 text-[8px] font-black text-primary rounded uppercase tracking-widest">Neural Core</div>
                                    </div>
                                    <p className="text-slate-500 text-xs font-medium uppercase tracking-widest italic leading-none">Inference engine parameters and intelligence level</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Model Type
                                            <Tooltip text="Switch between locally hosted models or cloud-based API endpoints." />
                                        </label>
                                        <select 
                                            value={settings.ai_model_type || 'Local LLM'} onChange={(e) => handleUpdate('ai_model_type', e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none uppercase font-bold tracking-tight shadow-sm cursor-pointer"
                                        >
                                            <option value="Local LLM">Local LLM (Private & Fast)</option>
                                            <option value="API Model">API Model (OpenAI / Claude)</option>
                                        </select>
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Active Embedding Model
                                            <Tooltip text="The mathematical model used to vectorize and index documents." />
                                        </label>
                                        <select 
                                            value={settings.embedding_model} onChange={(e) => handleUpdate('embedding_model', e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none uppercase font-bold tracking-tight shadow-sm cursor-pointer"
                                        >
                                            <option value="text-embedding-3-small">OpenAI 3-Small (768D)</option>
                                            <option value="text-embedding-3-large">OpenAI 3-Large (3072D)</option>
                                            <option value="bge-large-en">BGE Large (768D)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                        Response Mode
                                        <Tooltip text="Adjusts the trade-off between strict factual adherence and creative phrasing." />
                                    </label>
                                    <div className="grid grid-cols-3 gap-4">
                                        {['Precise', 'Balanced', 'Creative'].map(mode => (
                                            <button
                                                key={mode}
                                                onClick={() => handleUpdate('ai_response_mode', mode)}
                                                className={`p-4 rounded-xl border-2 transition-all flex flex-col items-center gap-2 group ${
                                                    settings.ai_response_mode === mode 
                                                    ? 'border-primary bg-primary/5 text-primary' 
                                                    : 'border-slate-100 bg-white text-slate-400 hover:border-slate-200 hover:text-slate-600'
                                                }`}
                                            >
                                                <div className={`w-2 h-2 rounded-full ${settings.ai_response_mode === mode ? 'bg-primary' : 'bg-slate-200 group-hover:bg-slate-300'}`} />
                                                <span className="text-[10px] font-black uppercase tracking-widest">{mode}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-10">
                                    <div className="space-y-4">
                                        <div className="flex justify-between items-center">
                                            <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                                Inference Temperature
                                                <Tooltip text="Controls randomness. Lower is more predictable, higher is more diverse." />
                                            </label>
                                            <span className="text-[10px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded">{settings.ai_temperature || 0.7}</span>
                                        </div>
                                        <input 
                                            type="range" min="0" max="1" step="0.1"
                                            value={settings.ai_temperature || 0.7} onChange={(e) => handleUpdate('ai_temperature', e.target.value)}
                                            className="w-full h-1.5 bg-slate-100 rounded-full appearance-none cursor-pointer accent-primary" 
                                        />
                                    </div>
                                    <div className="space-y-4">
                                        <div className="flex justify-between items-center">
                                            <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                                Max Tokens
                                                <Tooltip text="Sets the upper limit for the model's generated response length." />
                                            </label>
                                            <span className="text-[10px] font-black text-primary bg-primary/10 px-2 py-0.5 rounded">{settings.ai_max_tokens || 2048}</span>
                                        </div>
                                        <input 
                                            type="range" min="128" max="8192" step="128"
                                            value={settings.ai_max_tokens || 2048} onChange={(e) => handleUpdate('ai_max_tokens', e.target.value)}
                                            className="w-full h-1.5 bg-slate-100 rounded-full appearance-none cursor-pointer accent-primary" 
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'search' && (
                            <div className="space-y-10 animate-scale-in relative z-10">
                                <div>
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-2xl font-black text-slate-800 uppercase tracking-tighter">Search & Retrieval</h3>
                                        <div className="px-2 py-0.5 bg-slate-100 text-[8px] font-black text-slate-500 rounded uppercase tracking-widest">Heuristics</div>
                                    </div>
                                    <p className="text-slate-500 text-xs font-medium uppercase tracking-widest italic leading-none">Retrieval precision and hybrid ranking engine</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Top-K Results
                                            <Tooltip text="Number of contextually relevant chunks to pass to the model." />
                                        </label>
                                        <input 
                                            type="number"
                                            value={settings.search_top_k || 5} onChange={(e) => handleUpdate('search_top_k', e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none font-bold tracking-tight shadow-sm" 
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Similarity Threshold
                                            <Tooltip text="Minimum correlation score required for a chunk to be considered relevant." />
                                        </label>
                                        <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200 shadow-sm">
                                            <input 
                                                type="range" min="0" max="1" step="0.01"
                                                value={settings.search_similarity_threshold || 0.7} onChange={(e) => handleUpdate('search_similarity_threshold', e.target.value)}
                                                className="flex-1 h-1.5 bg-slate-200 rounded-full appearance-none cursor-pointer accent-primary" 
                                            />
                                            <span className="text-[10px] font-black text-slate-900 w-12 text-center">{settings.search_similarity_threshold || 0.7}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Base Chunk Size
                                            <Tooltip text="The character length of indexed text fragments." />
                                        </label>
                                        <input 
                                            type="number"
                                            value={settings.chunk_size || 500} onChange={(e) => handleUpdate('chunk_size', e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none font-bold tracking-tight shadow-sm" 
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Chunk Overlap
                                            <Tooltip text="Number of overlapping characters between neighboring chunks for context continuity." />
                                        </label>
                                        <input 
                                            type="number"
                                            value={settings.chunk_overlap || 50} onChange={(e) => handleUpdate('chunk_overlap', e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none font-bold tracking-tight shadow-sm" 
                                        />
                                    </div>
                                </div>

                                <div className="space-y-6">
                                    <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Retrieval Modes</label>
                                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                        {[
                                            { id: 'search_semantic_enabled', label: 'Semantic Search', icon: Cpu, desc: 'Neural meanings' },
                                            { id: 'search_keyword_enabled', label: 'Keyword Search', icon: Binary, desc: 'Exact matches' },
                                            { id: 'hybrid_toggle', label: 'Hybrid Mode', icon: Zap, desc: 'Balanced engine' }
                                        ].map(mode => (
                                            <label key={mode.id} className="flex items-center gap-4 p-5 bg-white border border-slate-200 shadow-sm rounded-2xl cursor-pointer hover:border-primary/40 hover:bg-slate-50/50 transition-all group">
                                                <div className={`p-2.5 rounded-xl transition-all ${settings[mode.id] === 'true' ? 'bg-primary text-white scale-110 shadow-lg shadow-primary/20' : 'bg-slate-100 text-slate-400 group-hover:bg-slate-200'}`}>
                                                    <mode.icon className="w-4 h-4" />
                                                </div>
                                                <div className="flex-1">
                                                    <p className={`text-[10px] font-black uppercase tracking-widest ${settings[mode.id] === 'true' ? 'text-slate-900' : 'text-slate-500'}`}>{mode.label}</p>
                                                    <p className="text-[8px] text-slate-400 font-bold uppercase mt-0.5">{mode.desc}</p>
                                                </div>
                                                <input 
                                                    type="checkbox" 
                                                    checked={settings[mode.id] === 'true'} 
                                                    onChange={(e) => handleUpdate(mode.id, String(e.target.checked))}
                                                    className="sr-only" 
                                                />
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'processing' && (
                            <div className="space-y-10 animate-scale-in relative z-10">
                                <div>
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-2xl font-black text-slate-800 uppercase tracking-tighter">Processing Pipeline</h3>
                                        <div className="px-2 py-0.5 bg-slate-100 text-[8px] font-black text-slate-500 rounded uppercase tracking-widest">Compute Core</div>
                                    </div>
                                    <p className="text-slate-500 text-xs font-medium uppercase tracking-widest italic leading-none">Parallelization and queue throughput logic</p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Batch Size
                                            <Tooltip text="Number of document fragments processed in a single parallel cycle." />
                                        </label>
                                        <input 
                                            type="number"
                                            value={settings.batch_size || 10} onChange={(e) => handleUpdate('batch_size', e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none font-bold tracking-tight shadow-sm" 
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Reprocess Strategy
                                            <Tooltip text="Determines behavior when re-running initialization on an existing directory." />
                                        </label>
                                        <select 
                                            value={settings.processing_reprocess_strategy || 'New Documents Only'} onChange={(e) => handleUpdate('processing_reprocess_strategy', e.target.value)}
                                            className="w-full bg-slate-50 border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none uppercase font-bold tracking-tight shadow-sm cursor-pointer"
                                        >
                                            <option value="New Documents Only">New Documents Only</option>
                                            <option value="All Documents">All Documents (Full Refresh)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {[
                                        { id: 'processing_auto_chunking', label: 'Auto Chunking', icon: Layers, desc: 'Automatic text fragmentation' },
                                        { id: 'processing_queue_enabled', label: 'Queue System', icon: HardDrive, desc: 'Background job management' }
                                    ].map(item => (
                                        <label key={item.id} className="flex items-center gap-4 p-6 bg-slate-50 border border-slate-200 shadow-sm rounded-2xl cursor-pointer hover:border-primary/40 hover:bg-white transition-all group">
                                            <div className={`p-3 rounded-xl transition-all ${settings[item.id] === 'true' ? 'bg-primary/20 text-primary' : 'bg-white border border-slate-200 text-slate-400'}`}>
                                                <item.icon className="w-5 h-5" />
                                            </div>
                                            <div className="flex-1">
                                                <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest flex items-center">
                                                    {item.label}
                                                </p>
                                                <p className="text-[9px] text-slate-500 font-bold uppercase mt-0.5">{item.desc}</p>
                                            </div>
                                            <div className="ml-auto relative inline-flex items-center cursor-pointer">
                                                <input 
                                                    type="checkbox" 
                                                    checked={settings[item.id] === 'true'} 
                                                    onChange={(e) => handleUpdate(item.id, String(e.target.checked))}
                                                    className="sr-only peer" 
                                                />
                                                <div className="w-10 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
                                            </div>
                                        </label>
                                    ))}
                                </div>
                            </div>
                        )}

                        {activeTab === 'security' && (
                            <div className="space-y-10 animate-scale-in relative z-10">
                                <div>
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-2xl font-black text-slate-800 uppercase tracking-tighter">Security & Access</h3>
                                        <div className="px-2 py-0.5 bg-red-100 text-[8px] font-black text-red-600 rounded uppercase tracking-widest">Sentinel</div>
                                    </div>
                                    <p className="text-slate-500 text-xs font-medium uppercase tracking-widest italic leading-none">Security roles and operational limits</p>
                                </div>

                                <div className="bg-slate-50 border border-slate-200 p-8 rounded-[2rem] flex flex-col items-start gap-8 shadow-sm">
                                    <div className="flex items-center gap-6 w-full">
                                        <div className={`w-16 h-16 shadow-sm flex items-center justify-center rounded-2xl border transition-all ${settings.security_admin_access_enabled === 'true' ? 'bg-primary/10 border-primary/20 text-primary' : 'bg-slate-100 border-slate-200 text-slate-400'}`}>
                                            <ShieldAlert className="w-8 h-8" />
                                        </div>
                                        <div className="flex-1">
                                            <p className="text-xs font-black text-slate-900 uppercase tracking-tighter flex items-center">
                                                Admin Operations Filter
                                                <Tooltip text="Requires multi-factor authorization for sensitive system changes." />
                                            </p>
                                            <p className="text-[10px] text-slate-500 font-medium tracking-tight mt-1">Restrict high-level changes to verified authority members only.</p>
                                        </div>
                                        <div className="relative inline-flex items-center cursor-pointer">
                                            <input 
                                                type="checkbox" 
                                                checked={settings.security_admin_access_enabled === 'true'} 
                                                onChange={(e) => handleUpdate('security_admin_access_enabled', String(e.target.checked))}
                                                className="sr-only peer" 
                                            />
                                            <div className="w-12 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full rtl:peer-checked:after:-translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
                                        </div>
                                    </div>

                                    <div className="w-full space-y-4 pt-4 border-t border-slate-200">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                            <div className="space-y-2">
                                                <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                                    Master API Key
                                                    <Tooltip text="The credential used for authenticating with the backend search engine." />
                                                </label>
                                                <div className="relative">
                                                    <input 
                                                        type="password"
                                                        value={settings.security_api_key || ''} onChange={(e) => handleUpdate('security_api_key', e.target.value)}
                                                        className="w-full bg-white border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none font-bold tracking-tight shadow-sm" 
                                                    />
                                                    <Eye className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 cursor-pointer hover:text-slate-600" />
                                                </div>
                                            </div>
                                            <div className="space-y-2">
                                                <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                                    Rate Limit (Req/Min)
                                                    <Tooltip text="Maximum number of requests allowed per user per minute." />
                                                </label>
                                                <input 
                                                    type="number"
                                                    value={settings.security_rate_limit || 60} onChange={(e) => handleUpdate('security_rate_limit', e.target.value)}
                                                    className="w-full bg-white border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none font-bold tracking-tight shadow-sm" 
                                                />
                                            </div>
                                        </div>
                                    </div>
                                    
                                    <div className="w-full space-y-2">
                                        <label className="text-[9px] font-black text-slate-500 uppercase tracking-widest flex items-center">
                                            Data Retention (Days)
                                            <Tooltip text="Number of days to keep analytics and search logs before purging." />
                                        </label>
                                        <input 
                                            type="number"
                                            value={settings.security_data_retention || 365} onChange={(e) => handleUpdate('security_data_retention', e.target.value)}
                                            className="w-full bg-white border border-slate-200 p-4 text-xs text-slate-900 rounded-xl focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all outline-none font-bold tracking-tight shadow-sm" 
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {activeTab === 'danger' && (
                            <div className="space-y-10 animate-scale-in relative z-10">
                                <div>
                                    <div className="flex items-center gap-3 mb-2">
                                        <h3 className="text-2xl font-black text-red-600 uppercase tracking-tighter">Danger Zone</h3>
                                        <div className="px-2 py-0.5 bg-red-100 text-[8px] font-black text-red-600 rounded uppercase tracking-widest">Restricted</div>
                                    </div>
                                    <p className="text-slate-500 text-xs font-medium uppercase tracking-widest italic leading-none">Irreversible system-wide destructive actions</p>
                                </div>

                                <div className="space-y-6">
                                    {[
                                        { id: 'reset', label: 'Full System Reset', icon: ShieldAlert, desc: 'Purge all documents, vectors, and processing history.', color: 'red' },
                                        { id: 'delete', label: 'Delete All Documents', icon: Trash2, desc: 'Remove physical file references and metadata.', color: 'slate' },
                                        { id: 'clear_vector', label: 'Clear Vector DB', icon: Layers, desc: 'Wipe all neural embeddings while keeping document metadata.', color: 'slate' }
                                    ].map(action => (
                                        <div key={action.id} className="p-8 bg-white border border-slate-200 rounded-[2rem] flex items-center gap-8 shadow-sm hover:border-red-200 transition-all group">
                                            <div className={`w-14 h-14 flex items-center justify-center rounded-2xl border transition-all ${action.color === 'red' ? 'bg-red-50 border-red-100 text-red-500' : 'bg-slate-50 border-slate-100 text-slate-400 group-hover:text-red-400 group-hover:bg-red-50'}`}>
                                                <action.icon className="w-7 h-7" />
                                            </div>
                                            <div className="flex-1">
                                                <p className="text-xs font-black text-slate-900 uppercase tracking-tighter">{action.label}</p>
                                                <p className="text-[10px] text-slate-500 font-medium tracking-tight mt-1">{action.desc}</p>
                                            </div>
                                            <button 
                                                onClick={() => handleDangerTrigger(action.id)}
                                                className={`px-8 py-3 rounded-xl text-[9px] font-black uppercase tracking-widest transition-all ${action.color === 'red' ? 'bg-red-500 text-white hover:bg-red-600 shadow-lg shadow-red-200' : 'bg-slate-100 text-slate-600 hover:bg-red-50 hover:text-red-500'}`}
                                            >
                                                Execute
                                            </button>
                                        </div>
                                    ))}
                                </div>

                                <div className="p-8 bg-amber-50 border border-amber-200 rounded-[2rem] flex items-start gap-6">
                                    <AlertTriangle className="w-10 h-10 text-amber-500 shrink-0" />
                                    <div>
                                        <p className="text-xs font-black text-amber-700 uppercase tracking-tighter">Cautionary Directive</p>
                                        <p className="text-[10px] text-amber-600 font-medium tracking-tight mt-1 leading-relaxed">
                                            These operations bypass standard safety protocols. Data recovery is impossible once a nuclear purge is initiated. 
                                            Ensure all critical decentralized assets are backed up before proceeding.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Danger Confirmation Modal */}
            {isDangerModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center px-4">
                    <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-md" onClick={() => setIsDangerModalOpen(false)} />
                    <div className="relative w-full max-w-md bg-white rounded-[2.5rem] p-10 shadow-2xl border border-slate-200 animate-scale-in">
                        <div className="flex flex-col items-center text-center mb-10">
                            <div className="w-20 h-20 bg-red-50 text-red-500 rounded-3xl flex items-center justify-center mb-6 shadow-sm border border-red-100">
                                <ShieldAlert className="w-10 h-10" />
                            </div>
                            <h3 className="text-2xl font-black text-slate-800 uppercase tracking-tighter mb-2 italic">Security Override</h3>
                            <p className="text-[10px] text-slate-500 font-black uppercase tracking-widest leading-relaxed">
                                You are about to initiate an irreversible <span className="text-red-500">Nuclear Operation</span>. 
                                This process cannot be halted once activated.
                            </p>
                        </div>

                        <div className="space-y-6">
                            <div className="space-y-2">
                                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest block text-center">
                                    Type <span className="text-red-500 underline underline-offset-4 font-black">CONFIRM</span> to authenticate
                                </label>
                                <input 
                                    autoFocus
                                    value={confirmInput}
                                    onChange={(e) => setConfirmInput(e.target.value.toUpperCase())}
                                    placeholder="..."
                                    className="w-full bg-slate-50 border-2 border-slate-100 p-5 text-center text-xl font-black text-slate-900 rounded-2xl focus:border-red-500 focus:ring-4 focus:ring-red-100 transition-all outline-none tracking-[0.2em]"
                                />
                            </div>

                            <div className="flex gap-4">
                                <button 
                                    onClick={() => setIsDangerModalOpen(false)}
                                    className="flex-1 py-4 text-[10px] font-black text-slate-500 uppercase tracking-widest hover:bg-slate-50 rounded-2xl transition-all"
                                >
                                    Abort
                                </button>
                                <button 
                                    disabled={confirmInput !== 'CONFIRM'}
                                    onClick={executeDangerAction}
                                    className={`flex-1 py-4 text-[10px] font-black uppercase tracking-widest rounded-2xl shadow-lg transition-all ${confirmInput === 'CONFIRM' ? 'bg-red-500 text-white hover:bg-red-600 shadow-red-200' : 'bg-slate-100 text-slate-300 cursor-not-allowed'}`}
                                >
                                    Proceed
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

export default SettingsPage
