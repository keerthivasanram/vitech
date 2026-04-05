import React from 'react'
import { FolderGit2, FileText, ChevronRight, Search } from 'lucide-react'

const ProjectCard = ({ name, docs, status, lastActivity, stagger }) => (
    <div className={`bg-white border border-slate-200 shadow-sm p-6 hover:bg-slate-50 hover:border-secondary/40 transition-all group cursor-pointer animate-page-in ${stagger} opacity-0 fill-mode-forwards hover:-translate-y-1`}>
        <div className="flex justify-between items-start mb-6">
            <div className="w-12 h-12 bg-secondary/10 flex items-center justify-center border border-secondary/20 text-secondary group-hover:bg-secondary/20 transition-colors">
                <FolderGit2 className="w-6 h-6 group-hover:scale-110 transition-transform" />
            </div>
            <div className="text-right">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 group-hover:text-secondary transition-colors">Assets</p>
                <p className="text-xl font-extrabold text-slate-900 tracking-tighter">{docs}</p>
            </div>
        </div>
        <div>
            <h3 className="text-lg font-bold text-slate-800 group-hover:text-secondary transition-colors mb-1 uppercase tracking-tight">{name}</h3>
            <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest mb-4 italic">Status: <span className="text-slate-700">{status}</span></p>
        </div>
        <div className="flex items-center justify-between pt-4 border-t border-slate-200">
            <span className="text-[10px] font-bold text-slate-500 uppercase">Last Sync: {lastActivity}</span>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-secondary group-hover:translate-x-1 transition-all" />
        </div>
    </div>
)

const ProjectsPage = () => {
    const projects = [
        { name: 'Alpha Redesign', docs: 12, status: 'In Progress', lastActivity: '2 hours ago' },
        { name: 'Beta Deployment', docs: 45, status: 'Testing', lastActivity: '1 day ago' },
        { name: 'Gamma Protocol', docs: 8, status: 'Planning', lastActivity: '3 days ago' },
        { name: 'Delta Analytics', docs: 156, status: 'Completed', lastActivity: '1 week ago' },
        { name: 'Epsilon Core', docs: 23, status: 'In Progress', lastActivity: '2 weeks ago' },
        { name: 'Zeta Migration', docs: 89, status: 'On Hold', lastActivity: '1 month ago' },
    ]

    return (
        <div className="max-w-6xl mx-auto py-12 px-6 animate-page-in opacity-0 fill-mode-forwards">
            <div className="flex items-center justify-between mb-12 border-b border-slate-200 pb-8 animate-sidebar-in delay-200">
                <div className="flex items-center gap-4 group">
                    <div className="w-12 h-12 bg-secondary/10 flex items-center justify-center border border-secondary/20 text-secondary group-hover:bg-secondary/20 group-hover:rotate-6 transition-all shadow-sm">
                        <FolderGit2 className="w-6 h-6" />
                    </div>
                    <div>
                        <h1 className="text-3xl font-extrabold text-slate-900 tracking-tighter uppercase group-hover:tracking-tight transition-all">Project Vault</h1>
                        <p className="text-[10px] text-secondary font-black tracking-widest uppercase">Initiative Index</p>
                    </div>
                </div>
                <div className="relative group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-hover:text-secondary transition-colors" />
                    <input
                        type="text"
                        placeholder="Filter projects..."
                        className="bg-white border border-slate-200 shadow-sm py-2.5 pl-11 pr-6 text-xs text-slate-900 uppercase font-bold tracking-widest outline-none focus:border-secondary/50 focus:ring-2 focus:ring-secondary/10 transition-all w-64 rounded-md"
                    />
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {projects.map((project, i) => (
                    <ProjectCard key={project.name} {...project} stagger={`stagger-${(i % 5) + 1}`} />
                ))}
            </div>
        </div>
    )
}

export default ProjectsPage
