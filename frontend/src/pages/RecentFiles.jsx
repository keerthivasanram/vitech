import React, { useState, useEffect } from 'react'
import { Clock, FileText, ArrowRight, FolderOpen, Filter, Search, Inbox } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getApiUrl } from '../config/apiConfig'

const CAD_EXTENSIONS = new Set(['dwg', 'dxf', 'step', 'stp', 'iges', 'igs', 'stl', 'obj']);

const getPreviewRoute = (file) => {
    const ext = (file.name || '').split('.').pop().toLowerCase();
    return CAD_EXTENSIONS.has(ext) ? `/cad-preview/${file.id}` : `/preview/${file.id}`;
};

const RecentFiles = () => {
    const [recentFiles, setRecentFiles] = useState([])
    const [loading, setLoading] = useState(true)

    useEffect(() => {
        const fetchRecent = async () => {
            try {
                const res = await fetch(getApiUrl('/api/documents'))
                const data = await res.json()
                // Already sorted by unshift in backend, but just in case:
                setRecentFiles(data.slice(0, 10))
            } catch (err) {
                console.error('Recent fetch failed:', err)
            } finally {
                setLoading(false)
            }
        }
        fetchRecent()
    }, [])

    return (
        <div className="max-w-5xl mx-auto py-12 px-6 animate-page-in">
            <div className="flex items-center justify-between mb-12 border-b border-slate-200 pb-8 animate-sidebar-in">
                <div className="flex items-center gap-4">
                    <div className="w-14 h-14 bg-primary/10 flex items-center justify-center border border-primary/20 text-primary rounded-2xl shadow-sm">
                        <Clock className="w-7 h-7" />
                    </div>
                    <div>
                        <h1 className="text-3xl font-black text-slate-900 tracking-tighter uppercase italic">Recent Activity</h1>
                        <p className="text-[10px] text-primary font-black tracking-widest uppercase italic">Neural Sync: Live Stream</p>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="py-24 text-center">
                    <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest animate-pulse">Syncing with Vault...</p>
                </div>
            ) : recentFiles.length > 0 ? (
                <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-2">
                        {recentFiles.map(file => (
                            <Link
                                key={file.id}
                                to={getPreviewRoute(file)}
                                className="premium-card bg-white border border-slate-200 shadow-sm p-6 flex items-center justify-between hover:border-primary/40 group animate-page-in mb-3 transition-all"
                            >
                                <div className="flex items-center gap-6">
                                    <div className="w-12 h-12 bg-slate-50 flex items-center justify-center border border-slate-200 group-hover:border-primary/50 transition-colors rounded-xl overflow-hidden shadow-sm">
                                        <FileText className="w-5 h-5 text-primary opacity-50 group-hover:opacity-100 transition-opacity" />
                                    </div>
                                    <div>
                                        <h3 className="text-sm font-black text-slate-800 uppercase tracking-tight group-hover:text-primary transition-colors">{file.name}</h3>
                                        <div className="flex items-center gap-3 mt-1">
                                            <span className="text-[10px] font-black text-primary uppercase tracking-widest">{file.client}</span>
                                            <span className="w-1 h-1 bg-slate-300 rounded-full" />
                                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">{file.size}</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex items-center gap-6">
                                    <div className="text-right">
                                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 italic">Ingested On</p>
                                        <p className="text-xs font-bold text-slate-900 uppercase tracking-tighter">{file.date}</p>
                                    </div>
                                    <div className="w-10 h-10 flex items-center justify-center bg-slate-50 border border-slate-200 shadow-sm rounded-full group-hover:bg-primary group-hover:border-primary group-hover:text-white transition-all group-hover:translate-x-1 text-slate-600">
                                        <ArrowRight className="w-4 h-4" />
                                    </div>
                                </div>
                            </Link>
                        ))}
                    </div>
                </div>
            ) : (
                <div className="py-24 text-center border-2 border-dashed border-slate-200 bg-slate-50 rounded-2xl min-h-[400px] flex flex-col items-center justify-center animate-scale-in">
                    <div className="w-16 h-16 bg-white border border-slate-200 shadow-sm flex items-center justify-center rounded-2xl mb-6 text-slate-400">
                        <Inbox className="w-8 h-8" />
                    </div>
                    <h3 className="text-xl font-bold text-slate-800 mb-2 uppercase tracking-tight">Vault is Empty</h3>
                    <p className="text-slate-500 text-sm font-medium italic mb-8 max-w-xs mx-auto">No documents have been indexed in the core registry yet.</p>
                    <Link to="/search" className="inline-flex items-center gap-2 px-8 py-3 bg-primary text-white text-[10px] font-black tracking-[0.2em] uppercase rounded-lg shadow-sm hover:shadow-md hover:bg-primary-hover hover:-translate-y-0.5 transition-all">
                        <Search className="w-4 h-4" /> Initialize Search
                    </Link>
                </div>
            )}
        </div>
    )
}

export default RecentFiles
