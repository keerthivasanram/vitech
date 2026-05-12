import React, { useState, useEffect } from 'react'
import { FileText, ArrowRight, Inbox, Cog } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig'

const CAD_EXTENSIONS    = new Set(['dwg', 'dxf', 'sldprt', 'sldasm', 'slddrw', 'prt', 'asm', 'ipt', 'iam', 'catpart', 'catproduct', '3ds', 'sat', 'fbx', 'dae', 'step', 'stp', 'iges', 'igs', 'stl', 'obj']);
const OFFICE_EXTENSIONS = new Set(['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'csv']);

const StatusBadge = ({ status }) => {
    const s = String(status || '').toLowerCase();
    if (s === 'indexed' || s === 'completed')
        return <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200">Indexed</span>;
    if (s === 'processing')
        return <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">Processing</span>;
    if (s === 'failed')
        return <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200">Failed</span>;
    return <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">{status || 'Unknown'}</span>;
};

const RecentFiles = () => {
    const [files, setFiles]     = useState([])
    const [loading, setLoading] = useState(true)
    const navigate = useNavigate()

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
    };

    const openLocalFile = async (filePath) => {
        try {
            const res = await fetch(getApiUrl('/api/upload/open-local'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...NGROK_HEADERS, 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` },
                body: JSON.stringify({ filePath })
            });
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                const data = await res.json();
                if (!data.success) console.error('Failed to open local file:', data.error);
            } else {
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = filePath.split(/[\\/]/).pop();
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 5000);
            }
        } catch (err) { console.error('Error opening local file:', err); }
    };

    const handleFileClick = (file) => {
        const ext = (file.name || '').split('.').pop().toLowerCase();
        if (CAD_EXTENSIONS.has(ext))    navigate(`/cad-preview/${file.id}`);
        else if (OFFICE_EXTENSIONS.has(ext)) openLocalFile(file.path);
        else navigate(`/preview/${file.id}`);
    };

    useEffect(() => {
        const fetchRecent = async () => {
            try {
                const res  = await fetch(getApiUrl('/api/documents'), { headers: authHeaders });
                const data = await res.json();
                setFiles(Array.isArray(data) ? data.slice(0, 20) : []);
            } catch (err) {
                console.error('Recent fetch failed:', err);
            } finally {
                setLoading(false);
            }
        };
        fetchRecent();
    }, []);

    return (
        <div className="max-w-4xl mx-auto space-y-6 animate-page-in">
            {/* Page header */}
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-xl font-semibold text-slate-900">Recent Files</h1>
                    <p className="text-sm text-slate-500 mt-0.5">Latest uploads and indexed documents</p>
                </div>
                <div className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 border border-primary/20 rounded-lg">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                    <span className="text-xs text-primary font-medium">Live</span>
                </div>
            </div>

            {/* Content */}
            <div className="premium-card overflow-hidden">
                {/* Table header */}
                <div className="grid grid-cols-[1fr_auto_auto_auto] gap-4 px-4 py-3 border-b border-slate-100 text-[11px] font-semibold uppercase tracking-wider text-slate-400 bg-slate-50">
                    <span>File</span>
                    <span className="hidden sm:block">Client</span>
                    <span className="hidden md:block">Date</span>
                    <span>Status</span>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-16 gap-3 text-slate-400">
                        <Cog className="w-5 h-5 animate-spin" />
                        <span className="text-sm">Loading files…</span>
                    </div>
                ) : files.length > 0 ? (
                    <div className="divide-y divide-slate-100">
                        {files.map(file => (
                            <button
                                key={file.id}
                                onClick={() => handleFileClick(file)}
                                className="w-full grid grid-cols-[1fr_auto_auto_auto] gap-4 items-center px-4 py-3 hover:bg-slate-50 transition-colors group text-left"
                            >
                                {/* Name + icon */}
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center shrink-0">
                                        <FileText className="w-4 h-4 text-slate-400" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-sm text-slate-700 group-hover:text-slate-900 transition-colors truncate">{file.name}</p>
                                        <p className="text-xs text-slate-400">{file.size}</p>
                                    </div>
                                </div>
                                {/* Client */}
                                <span className="hidden sm:block text-xs text-slate-500 text-right max-w-[120px] truncate">{file.client || '—'}</span>
                                {/* Date */}
                                <span className="hidden md:block text-xs text-slate-400">{file.date || '—'}</span>
                                {/* Status */}
                                <StatusBadge status={file.status} />
                            </button>
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-20 text-center">
                        <Inbox className="w-10 h-10 text-slate-300 mb-4" />
                        <p className="text-sm font-medium text-slate-500 mb-1">No documents indexed yet</p>
                        <p className="text-xs text-slate-400 mb-6">Upload files to start building your knowledge base</p>
                        <Link
                            to="/upload"
                            className="inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-white text-sm font-medium rounded-lg transition-colors"
                        >
                            Upload Files <ArrowRight className="w-4 h-4" />
                        </Link>
                    </div>
                )}
            </div>
        </div>
    )
}

export default RecentFiles
