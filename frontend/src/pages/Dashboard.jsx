import React, { useState, useEffect } from 'react'
import { Search, ArrowRight, FileText, Filter, Calendar, FolderSearch, Clock, Users, Briefcase, Download, Maximize2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { getApiUrl } from '../config/apiConfig'

const QuickAction = ({ icon: Icon, label, desc, to }) => (
    <Link
        to={to}
        className="p-7 border bg-white border-slate-100 transition-all duration-500 group flex flex-col justify-between h-52 premium-card relative overflow-hidden hover:bg-primary hover:border-primary shadow-[0_10px_30px_-10px_rgba(0,0,0,0.04)] hover:shadow-[0_20px_40px_-15px_rgba(74,222,128,0.3)]"
    >
        <div className="absolute -right-8 -top-8 w-24 h-24 bg-white/10 rounded-full blur-2xl opacity-0 group-hover:opacity-100 group-hover:scale-150 transition-all duration-700" />
        <div className="w-14 h-14 flex items-center justify-center bg-primary/5 border border-primary/10 text-primary rounded-2xl transition-all duration-500 group-hover:rotate-[10deg] group-hover:scale-110 group-hover:bg-white/20 group-hover:text-white group-hover:border-white/30">
            <Icon className="w-7 h-7" />
        </div>
        <div className="relative z-10 transition-colors duration-500">
            <h4 className="text-base font-black uppercase tracking-wider mb-1.5 text-slate-900 group-hover:text-white transition-colors duration-500">{label}</h4>
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-slate-400 group-hover:text-white/80 transition-colors duration-500">{desc}</p>
        </div>
    </Link>
)

const RecentDoc = ({ name, date, size, id }) => (
    <div className="flex items-center justify-between p-6 bg-white border border-slate-100 hover:border-primary/40 transition-all duration-300 group shadow-[0_4px_20px_-10px_rgba(0,0,0,0.02)] hover:shadow-[0_15px_35px_-10px_rgba(0,0,0,0.06)] cursor-pointer rounded-2xl mb-3">
        <div className="flex items-center gap-5">
            <div className="w-12 h-12 bg-slate-50 flex items-center justify-center border border-slate-100 rounded-xl group-hover:bg-primary/10 group-hover:border-primary/20 group-hover:scale-110 transition-all duration-300">
                <FileText className="w-6 h-6 text-slate-400 group-hover:text-primary transition-colors" />
            </div>
            <div>
                <h4 className="text-sm font-black text-slate-800 group-hover:text-primary transition-colors uppercase tracking-tight">{name}</h4>
                <div className="flex items-center gap-2 mt-0.5">
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{date}</p>
                    <span className="w-1 h-1 bg-slate-200 rounded-full" />
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">{size}</p>
                </div>
            </div>
        </div>
        <div className="flex items-center gap-6">
            <div className="flex gap-2 opacity-0 group-hover:opacity-100 translate-x-4 group-hover:translate-x-0 transition-all duration-300">
                <button className="p-2.5 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-all"><Maximize2 className="w-4 h-4" /></button>
                <button className="p-2.5 text-slate-400 hover:text-primary hover:bg-primary/5 rounded-lg transition-all"><Download className="w-4 h-4" /></button>
            </div>
            <Link to={`/preview/${id}`} className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 group-hover:bg-primary transition-all duration-300 group-hover:text-white group-hover:border-primary group-hover:shadow-lg group-hover:shadow-primary/30 text-slate-400">
                <ArrowRight className="w-5 h-5" />
            </Link>
        </div>
    </div>
)

const Dashboard = () => {
    const [searchFocused, setSearchFocused] = useState(false)
    const [query, setQuery] = useState('')
    const [recentDocs, setRecentDocs] = useState([])
    const navigate = useNavigate()

    useEffect(() => {
        const fetchRecent = async () => {
            try {
                const res = await fetch(getApiUrl('/api/documents'))
                const data = await res.json()
                setRecentDocs(data.slice(0, 4))
            } catch (err) {
                console.error('Dashboard fetch failed:', err)
            }
        }
        fetchRecent()
    }, [])

    return (
        <div className="max-w-7xl mx-auto py-16 px-8 animate-page-in relative">
            {/* Background Glow */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[600px] hero-gradient pointer-events-none opacity-40 z-0" />

            {/* Search Section */}
            <div className="text-center mb-24 relative z-10">
                <div className="inline-flex items-center gap-3 px-4 py-1.5 bg-white border border-slate-200 text-primary text-[10px] font-black tracking-[0.4em] uppercase mb-10 rounded-full shadow-sm hover:border-primary/30 hover:shadow-primary/10 transition-all duration-500 cursor-default">
                    <span className="relative flex h-2 w-2">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                        <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
                    </span>
                    Neural Intelligence Search
                </div>
                
                <h1 className="text-7xl font-black tracking-tighter text-slate-900 mb-12 uppercase italic leading-[0.9] flex flex-col items-center">
                    <span className="opacity-10 text-9xl absolute -top-12 blur-[1px] select-none">SEARCH</span>
                    <span className="relative">Find Everything</span>
                </h1>

                <div className={
                    `relative max-w-5xl mx-auto group transition-all duration-700 rounded-[2.5rem] p-1 ${searchFocused ? 'scale-[1.02]' : ''}`
                }>
                    <div className={`absolute inset-0 bg-primary/25 blur-[100px] transition-opacity duration-1000 ${searchFocused ? 'opacity-40' : 'opacity-0'}`} />
                    
                    <div className={`relative flex items-center glass-hero transition-all duration-700 rounded-[2rem] overflow-hidden ${searchFocused ? 'ring-2 ring-primary/30 ring-offset-4 ring-offset-transparent' : ''}`}>
                        <Search className={`ml-10 w-8 h-8 transition-all duration-500 ${searchFocused ? 'text-primary scale-110 rotate-12' : 'text-slate-300 group-hover:text-slate-400'}`} />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="SEARCH DOCUMENTS, ENTITIES, OR KNOWLEDGE..."
                            className="flex-1 bg-transparent py-10 px-8 text-2xl text-slate-800 placeholder:text-slate-300 outline-none font-black tracking-tighter uppercase"
                            onFocus={() => setSearchFocused(true)}
                            onBlur={() => setSearchFocused(false)}
                            onKeyDown={(e) => e.key === 'Enter' && navigate(`/search?q=${query}`)}
                        />
                        <button
                            onClick={() => navigate(`/search?q=${query}`)}
                            className="mr-4 bg-primary hover:bg-primary-hover text-white px-14 py-6 text-sm font-black tracking-[0.4em] transition-all duration-500 shadow-[0_15px_35px_-10px_rgba(74,222,128,0.5)] hover:shadow-primary/60 hover:-translate-y-1 hover:scale-105 active:scale-95 uppercase rounded-2xl"
                        >
                            EXECUTE
                        </button>
                    </div>
                </div>
            </div>

            {/* Employee Quick Functions */}
            <div className="mb-28 relative z-10">
                <div className="flex items-center gap-6 mb-12 overflow-hidden">
                    <h3 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.6em] whitespace-nowrap">Enterprise Core Flow</h3>
                    <div className="h-px bg-slate-200/50 flex-1" />
                </div>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    <QuickAction icon={Search} label="Neural Search" desc="DEEP DATA EXTRACTION" to="/search" />
                    <QuickAction icon={Users} label="Client Matrix" desc="ENTITY DATA REPOSITORY" to="/clients" />
                    <QuickAction icon={Briefcase} label="Project Hub" desc="INFRASTRUCTURE MAPPING" to="/projects" />
                    <QuickAction icon={Clock} label="History Log" desc="WORKSPACE ARCHIVE" to="/recent" />
                </div>
            </div>

            {/* Recent Activity */}
            <div className="relative z-10">
                <div className="flex items-center justify-between mb-10 pb-6 border-b border-slate-100">
                    <div className="flex items-center gap-4">
                        <div className="p-2.5 bg-primary/10 rounded-xl relative">
                            <Clock className="w-6 h-6 text-primary" />
                            <div className="absolute inset-0 bg-primary/20 blur-lg" />
                        </div>
                        <h3 className="text-2xl font-black text-slate-900 tracking-tighter uppercase italic">Recent Stream</h3>
                    </div>
                    <Link to="/recent" className="flex items-center gap-2 group">
                        <span className="text-[10px] font-black text-slate-400 group-hover:text-primary transition-colors tracking-[0.3em] uppercase">Enterprise Archive</span>
                        <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-primary group-hover:translate-x-1 transition-all" />
                    </Link>
                </div>

                <div className="grid grid-cols-1 gap-2">
                    {recentDocs.length > 0 ? recentDocs.map((doc, idx) => (
                        <RecentDoc
                            key={doc.id}
                            id={doc.id}
                            name={doc.name}
                            date={doc.date}
                            size={doc.size}
                        />
                    )) : (
                        <div className="py-20 text-center bg-white border border-slate-100 rounded-3xl shadow-sm">
                            <p className="text-[10px] font-black text-slate-300 uppercase tracking-[0.5em] italic">No active data streams detected</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )
}

export default Dashboard
