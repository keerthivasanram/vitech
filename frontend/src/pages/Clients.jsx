import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { getApiUrl } from '../config/apiConfig'
import { 
    Users, 
    ChevronRight, 
    Search, 
    Building2, 
    ArrowLeft, 
    FileText, 
    Filter, 
    LayoutGrid, 
    FileType, 
    ExternalLink,
    Clock,
    Eye
} from 'lucide-react'

// --- SearchResult Component (Localized for Portal) ---
const PortalFileRow = ({ doc, onPreview }) => (
    <div className="group flex items-center justify-between p-4 bg-white border border-slate-200 rounded-2xl hover:border-primary/40 hover:shadow-md transition-all animate-scale-in">
        <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-slate-50 flex items-center justify-center rounded-xl border border-slate-100 group-hover:bg-primary/5 transition-colors">
                <FileText className="w-5 h-5 text-slate-400 group-hover:text-primary transition-colors" />
            </div>
            <div>
                <h4 className="text-sm font-bold text-slate-900 group-hover:text-primary transition-colors truncate max-w-md uppercase tracking-tight">{doc.name}</h4>
                <div className="flex items-center gap-3 mt-1">
                    <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1.5 border-r border-slate-100 pr-3">
                        <Clock className="w-3 h-3" /> {doc.date}
                    </span>
                    <span className="text-[9px] font-black text-primary uppercase tracking-widest">{doc.size}</span>
                </div>
            </div>
        </div>
        <button 
            onClick={onPreview}
            className="p-2.5 bg-slate-50 text-slate-400 hover:bg-primary hover:text-white rounded-xl transition-all border border-slate-100 hover:border-primary shadow-sm"
        >
            <Eye className="w-4 h-4" />
        </button>
    </div>
)

const ClientCard = ({ name, docs, industry, lastActivity, onClick }) => (
    <div 
        onClick={onClick}
        className="bg-white border border-slate-200 shadow-sm p-6 hover:bg-slate-50 hover:border-primary/40 transition-all group cursor-pointer animate-page-in hover:-translate-y-1"
    >
        <div className="flex justify-between items-start mb-6">
            <div className="w-12 h-12 bg-primary/10 flex items-center justify-center border border-primary/20 text-primary group-hover:bg-primary/20 transition-colors">
                <Building2 className="w-6 h-6 group-hover:scale-110 transition-transform" />
            </div>
            <div className="text-right">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 group-hover:text-primary transition-colors">Documents</p>
                <p className="text-xl font-extrabold text-slate-900 tracking-tighter">{docs}</p>
            </div>
        </div>
        <div>
            <h3 className="text-lg font-bold text-slate-800 group-hover:text-primary transition-colors mb-1 uppercase tracking-tight">{name}</h3>
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4 italic">{industry}</p>
        </div>
        <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <span className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> {lastActivity}</span>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-primary group-hover:translate-x-1 transition-all" />
        </div>
    </div>
)

const ClientsPage = () => {
    const navigate = useNavigate()
    const [clients, setClients] = useState([])
    const [isLoading, setIsLoading] = useState(true)
    const [searchTerm, setSearchTerm] = useState('')
    const [selectedClient, setSelectedClient] = useState(null)
    const [clientDocs, setClientDocs] = useState([])
    const [fileTypeFilter, setFileTypeFilter] = useState('All')
    const [subSearch, setSubSearch] = useState('') // New state for searching within client docs

    useEffect(() => {
        fetchClients()
    }, [])

    useEffect(() => {
        if (selectedClient) {
            fetchClientDocuments(selectedClient.name, fileTypeFilter)
        }
    }, [selectedClient, fileTypeFilter])

    const fetchClients = async () => {
        try {
            const res = await fetch(getApiUrl('/api/clients'))
            const data = await res.json()
            setClients(data)
        } catch (err) {
            console.error('Failed to load clients:', err)
        } finally {
            setIsLoading(false)
        }
    }

    const fetchClientDocuments = async (name, type) => {
        try {
            const url = getApiUrl(`/api/clients/${encodeURIComponent(name)}/documents${type !== 'All' ? `?fileType=${type}` : ''}`)
            const res = await fetch(url)
            const data = await res.json()
            setClientDocs(data)
        } catch (err) {
            console.error('Failed to load client docs:', err)
        }
    }

    const filteredClients = clients.filter(c => 
        c.name.toLowerCase().includes(searchTerm.toLowerCase())
    )

    if (selectedClient) {
        return (
            <div className="max-w-6xl mx-auto py-12 px-6 animate-page-in">
                {/* Portal Header */}
                <div className="flex items-center justify-between mb-12 border-b border-slate-200 pb-8">
                    <div className="flex items-center gap-6">
                        <button 
                            onClick={() => setSelectedClient(null)}
                            className="w-12 h-12 bg-white border border-slate-200 hover:border-primary/40 flex items-center justify-center text-slate-400 hover:text-primary rounded-xl transition-all shadow-sm group"
                        >
                            <ArrowLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                        </button>
                        <div>
                            <h1 className="text-3xl font-black text-slate-900 tracking-tighter uppercase">{selectedClient.name}</h1>
                            <p className="text-[10px] text-primary font-black tracking-widest uppercase mt-1">Secure Client Repository</p>
                        </div>
                    </div>
                    <div className="hidden md:flex flex-col items-end">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1">Archive Strength</span>
                        <div className="flex items-center gap-2">
                             <div className="w-24 h-2 bg-slate-100 border border-slate-200 rounded-full overflow-hidden">
                                <div className="h-full bg-primary" style={{ width: '65%' }} />
                             </div>
                             <span className="text-[10px] font-black text-slate-900">{selectedClient.docs} Units</span>
                        </div>
                    </div>
                </div>

                {/* Filter Sub-header */}
                <div className="flex flex-col md:flex-row md:items-center justify-between mb-10 gap-6">
                    <div className="flex items-center gap-3 p-1.5 bg-slate-100/50 border border-slate-200 rounded-2xl overflow-x-auto scrollbar-hide">
                        {['All', 'PDF', 'DOCX', 'XLSX', 'TXT'].map(type => (
                            <button
                                key={type}
                                onClick={() => setFileTypeFilter(type)}
                                className={`px-6 py-2.5 text-[10px] font-black uppercase tracking-widest transition-all rounded-xl border ${
                                    fileTypeFilter === type 
                                    ? 'bg-primary text-white border-primary shadow-md' 
                                    : 'bg-white text-slate-500 border-slate-200 hover:border-slate-300'
                                }`}
                            >
                                {type}
                            </button>
                        ))}
                    </div>
                    <div className="relative group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-300 group-focus-within:text-primary transition-colors" />
                        <input 
                            type="text" 
                            placeholder="Search within client..."
                            value={subSearch}
                            onChange={(e) => setSubSearch(e.target.value)}
                            className="bg-white border border-slate-200 py-2.5 pl-11 pr-6 text-[10px] text-slate-900 uppercase font-black tracking-widest outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all w-64 rounded-xl shadow-sm"
                        />
                    </div>
                </div>

                {/* File List */}
                <div className="space-y-4">
                    {clientDocs
                        .filter(doc => (doc.name || '').toLowerCase().includes(subSearch.toLowerCase()))
                        .length > 0 ? (
                        clientDocs
                            .filter(doc => (doc.name || '').toLowerCase().includes(subSearch.toLowerCase()))
                            .map(doc => (
                                <PortalFileRow 
                                    key={doc.id} 
                                    doc={doc} 
                                    onPreview={() => window.open(getApiUrl(`/api/upload/preview?path=${encodeURIComponent(doc.path)}`), '_blank')} 
                                />
                            ))
                    ) : (
                        <div className="py-32 text-center border-2 border-dashed border-slate-200 rounded-[3rem] bg-slate-50/50">
                            <FileText className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                            <p className="text-[11px] font-black text-slate-400 uppercase tracking-widest italic">Zero documents indexed for this type</p>
                        </div>
                    )}
                </div>
            </div>
        )
    }

    return (
        <div className="max-w-6xl mx-auto py-12 px-6 animate-page-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between mb-12 border-b border-slate-200 pb-8 animate-sidebar-in delay-200">
                <div className="flex items-center gap-4 group">
                    <div className="w-12 h-12 bg-primary/10 flex items-center justify-center border border-primary/20 text-primary group-hover:bg-primary/20 group-hover:rotate-6 transition-all shadow-sm">
                        <Users className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tighter uppercase group-hover:tracking-tight transition-all">Client Directory</h1>
                        <p className="text-[10px] text-primary font-black tracking-widest uppercase">Entity Browse System</p>
                    </div>
                </div>
                <div className="relative group mt-6 md:mt-0">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-hover:text-primary transition-colors" />
                    <input
                        type="text"
                        placeholder="Filter entities..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="bg-white border border-slate-200 shadow-sm py-2.5 pl-11 pr-6 text-xs text-slate-900 uppercase font-bold tracking-widest outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all w-full md:w-64 rounded-md"
                    />
                </div>
            </div>

            {isLoading ? (
                <div className="py-32 text-center">
                    <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin mx-auto mb-6" />
                    <p className="text-[10px] font-black text-primary uppercase tracking-[0.4em] animate-pulse">Synchronizing Entities...</p>
                </div>
            ) : filteredClients.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredClients.map((client) => (
                        <ClientCard 
                            key={client.name} 
                            {...client} 
                            onClick={() => setSelectedClient(client)}
                        />
                    ))}
                </div>
            ) : (
                <div className="py-40 text-center border-2 border-dashed border-slate-200 rounded-[3rem] bg-slate-50/50">
                    <Building2 className="w-16 h-16 text-slate-200 mx-auto mb-6" />
                    <h3 className="text-xl font-black text-slate-800 uppercase tracking-widest mb-2">No active clients found</h3>
                    <p className="text-[10px] text-slate-500 uppercase font-black tracking-widest">Index documents using the upload portal to populate these containers</p>
                </div>
            )}
        </div>
    )
}

export default ClientsPage
