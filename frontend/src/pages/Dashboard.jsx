import React, { useState, useEffect } from 'react'
import { ArrowRight, FileText, Clock, Users, Search, Upload, Activity, Layers, ArrowUpRight, FolderGit2 } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig'

const StatCard = ({ icon: Icon, label, value, color = 'primary' }) => {
    const colors = {
        primary: 'text-primary bg-primary/10 border-primary/20',
        blue:    'text-blue-500  bg-blue-50   border-blue-200',
        violet:  'text-violet-500 bg-violet-50 border-violet-200',
        amber:   'text-amber-500 bg-amber-50  border-amber-200',
    };
    return (
        <div className="premium-card p-5">
            <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg border ${colors[color]} mb-4`}>
                <Icon className="w-4.5 h-4.5" strokeWidth={2} />
            </div>
            <p className="text-2xl font-semibold text-slate-900 mb-1">{value}</p>
            <p className="text-sm text-slate-500">{label}</p>
        </div>
    );
};

const QuickLink = ({ icon: Icon, label, desc, to }) => (
    <Link
        to={to}
        className="group flex items-center justify-between p-4 bg-slate-50 border border-slate-200 rounded-xl hover:border-primary/30 hover:bg-white transition-all"
    >
        <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary">
                <Icon className="w-4 h-4" />
            </div>
            <div>
                <p className="text-sm font-medium text-slate-700 group-hover:text-primary transition-colors">{label}</p>
                <p className="text-xs text-slate-400">{desc}</p>
            </div>
        </div>
        <ArrowUpRight className="w-4 h-4 text-slate-300 group-hover:text-primary transition-colors" />
    </Link>
);

const DocRow = ({ name, date, size, id }) => {
    const navigate = useNavigate();
    return (
        <button
            onClick={() => navigate(`/preview/${id}`)}
            className="w-full flex items-center justify-between px-4 py-3 rounded-lg hover:bg-slate-50 transition-colors group"
        >
            <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4 text-slate-400" />
                </div>
                <div className="min-w-0 text-left">
                    <p className="text-sm text-slate-700 group-hover:text-slate-900 transition-colors truncate">{name}</p>
                    <p className="text-xs text-slate-400">{date} · {size}</p>
                </div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-primary transition-colors shrink-0 ml-3" />
        </button>
    );
};

const StatSkeleton = () => (
    <div className="premium-card p-5 animate-pulse">
        <div className="w-9 h-9 rounded-lg bg-slate-200 mb-4" />
        <div className="h-7 w-12 bg-slate-200 rounded mb-2" />
        <div className="h-4 w-24 bg-slate-100 rounded" />
    </div>
);

const Dashboard = () => {
    const [recentDocs, setRecentDocs]   = useState([])
    const [stats,      setStats]        = useState({ projects: 0, clients: 0 })
    const [isLoading,  setIsLoading]    = useState(true)
    const navigate = useNavigate()

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
    };

    useEffect(() => {
        const fetchData = async () => {
            try {
                const [docsRes, clientsRes, projectsRes] = await Promise.all([
                    fetch(getApiUrl('/api/documents'), { headers: authHeaders }),
                    fetch(getApiUrl('/api/clients'),   { headers: authHeaders }),
                    fetch(getApiUrl('/api/projects'),  { headers: authHeaders })
                ]);
                const docs     = await docsRes.json();
                const clients  = await clientsRes.json().catch(() => []);
                const projects = await projectsRes.json().catch(() => []);
                setRecentDocs(Array.isArray(docs) ? docs.slice(0, 6) : []);
                setStats({
                    projects: Array.isArray(projects) ? projects.length : 0,
                    clients:  Array.isArray(clients)  ? clients.length  : 0
                });
            } catch (err) {
                console.error('Dashboard fetch failed:', err);
            } finally {
                setIsLoading(false);
            }
        };
        fetchData();
    }, []);

    return (
        <div className="max-w-5xl mx-auto space-y-6 animate-page-in">
            {/* Page header */}
            <div>
                <h1 className="text-xl font-semibold text-slate-900">Dashboard</h1>
                <p className="text-sm text-slate-500 mt-0.5">Overview of your document intelligence platform</p>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {isLoading ? (
                    <>
                        <StatSkeleton /><StatSkeleton /><StatSkeleton /><StatSkeleton />
                    </>
                ) : (
                    <>
                        <StatCard icon={FolderGit2} label="Total Projects" value={stats.projects} color="primary" />
                        <StatCard icon={Users}    label="Clients"         value={stats.clients}   color="blue"    />
                        <StatCard icon={Activity} label="AI Status"       value="Online"          color="violet"  />
                        <StatCard icon={Layers}   label="System"          value="Active"          color="amber"   />
                    </>
                )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Quick access */}
                <div className="lg:col-span-1 space-y-4">
                    <h2 className="text-sm font-medium text-slate-400 uppercase tracking-wider">Quick Access</h2>
                    <div className="space-y-2">
                        <QuickLink icon={Search} label="Search Documents" desc="Semantic & keyword search" to="/search" />
                        <QuickLink icon={Upload} label="Upload Files"     desc="Ingest new documents"     to="/upload" />
                        <QuickLink icon={Users}  label="Clients"          desc="Browse client repos"      to="/clients" />
                        <QuickLink icon={Clock}  label="Recent Files"     desc="Latest activity stream"   to="/recent" />
                    </div>
                </div>

                {/* Recent documents */}
                <div className="lg:col-span-2">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-sm font-medium text-slate-400 uppercase tracking-wider">Recent Documents</h2>
                        <Link to="/recent" className="flex items-center gap-1 text-xs text-primary hover:text-primary-hover transition-colors">
                            View all <ArrowRight className="w-3 h-3" />
                        </Link>
                    </div>
                    <div className="premium-card divide-y divide-slate-100">
                        {recentDocs.length > 0 ? (
                            recentDocs.map(doc => (
                                <DocRow key={doc.id} id={doc.id} name={doc.name} date={doc.date} size={doc.size} />
                            ))
                        ) : (
                            <div className="flex flex-col items-center justify-center py-16 text-center">
                                <FileText className="w-8 h-8 text-slate-300 mb-3" />
                                <p className="text-sm text-slate-500">No documents yet</p>
                                <p className="text-xs text-slate-400 mt-1">Upload files to get started</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    )
}

export default Dashboard
