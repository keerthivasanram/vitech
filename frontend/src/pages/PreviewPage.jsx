import React, { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig';
import { FileText, ArrowLeft, Shield, ExternalLink, Sparkles } from "lucide-react";

export default function PreviewPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const [docData, setDocData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [viewMode, setViewMode] = useState('original');

    useEffect(() => {
        fetch(getApiUrl(`/api/preview/${id}`), {
            headers: { ...NGROK_HEADERS, 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` }
        })
            .then(res => { if (!res.ok) throw new Error('Document not found'); return res.json(); })
            .then(res => { setDocData(res); setLoading(false); })
            .catch(err => { console.error(err); setError(err.message); setLoading(false); });
    }, [id]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 gap-4">
                <div className="w-10 h-10 border-2 border-slate-200 border-t-primary rounded-full animate-spin" />
                <p className="text-xs text-slate-500 uppercase tracking-widest animate-pulse">Loading document…</p>
            </div>
        );
    }

    if (error || !docData) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 gap-4 p-8 text-center">
                <Shield className="w-10 h-10 text-red-500 mb-2" />
                <h2 className="text-lg font-semibold text-slate-900">Document Not Found</h2>
                <p className="text-sm text-slate-500 max-w-sm">{error || 'Document could not be loaded.'}</p>
                <button
                    onClick={() => navigate(-1)}
                    className="mt-4 px-5 py-2 bg-white border border-slate-200 text-slate-600 hover:text-slate-900 text-sm rounded-lg transition-colors shadow-sm"
                >
                    Go Back
                </button>
            </div>
        );
    }

    const searchParams = new URLSearchParams(location.search);
    const searchQuery = searchParams.get('search');

    const authToken = localStorage.getItem('auth_token');
    let fileUrl = getApiUrl(`/api/upload/preview?path=${encodeURIComponent(docData.path)}${authToken ? `&token=${authToken}` : ''}`);
    if (searchQuery && docData.name.toLowerCase().endsWith('.pdf')) {
        fileUrl += `#search=${encodeURIComponent(searchQuery)}`;
    }

    return (
        <div className="min-h-screen bg-slate-50 animate-page-in flex flex-col">
            {/* Top nav */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-white/80 backdrop-blur-sm shrink-0">
                <button
                    onClick={() => navigate(-1)}
                    className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-900 transition-colors group"
                >
                    <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
                    Back
                </button>

                <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg shadow-sm">
                    <button
                        onClick={() => setViewMode('original')}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${viewMode === 'original' ? 'bg-primary/10 text-primary' : 'text-slate-500 hover:text-slate-900'}`}
                    >
                        Original
                    </button>
                    <button
                        onClick={() => setViewMode('neural')}
                        className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors ${viewMode === 'neural' ? 'bg-primary/10 text-primary' : 'text-slate-500 hover:text-slate-900'}`}
                    >
                        Extracted Text
                    </button>
                </div>
            </div>

            {/* Main card */}
            <div className="flex-1 flex flex-col mx-6 my-6 premium-card overflow-hidden">
                {/* Card header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50 shrink-0">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 bg-primary/10 border border-primary/20 rounded-lg flex items-center justify-center shrink-0">
                            <FileText className="w-4 h-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-sm font-medium text-slate-900 truncate">{docData.name}</h2>
                            <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                                <span className="w-1.5 h-1.5 bg-primary/60 rounded-full animate-pulse" />
                                {viewMode === 'original' ? 'Original file' : 'Extracted text'}
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={async () => {
                            try {
                                const res = await fetch(getApiUrl('/api/upload/open-local'), {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('auth_token')}` },
                                    body: JSON.stringify({ filePath: docData.path })
                                });
                                const contentType = res.headers.get('content-type') || '';
                                if (contentType.includes('application/json')) {
                                    const data = await res.json();
                                    if (!data.success) alert(data.error || 'Failed to open local file');
                                } else {
                                    const blob = await res.blob();
                                    const url = URL.createObjectURL(blob);
                                    const a = document.createElement('a');
                                    a.href = url;
                                    a.download = (docData.path || 'file').split(/[\\/]/).pop();
                                    document.body.appendChild(a);
                                    a.click();
                                    document.body.removeChild(a);
                                    setTimeout(() => URL.revokeObjectURL(url), 5000);
                                }
                            } catch (err) {
                                console.error('Error opening local file:', err);
                            }
                        }}
                        className="p-2 text-slate-400 hover:text-primary hover:bg-primary/10 rounded-lg transition-colors"
                        title="Open from Local Directory"
                    >
                        <ExternalLink className="w-4 h-4" />
                    </button>
                </div>

                {/* Content area */}
                <div className="flex-1 relative overflow-hidden">
                    {viewMode === 'original' ? (
                        <div className="absolute inset-0 bg-white">
                            <iframe
                                src={fileUrl}
                                className="w-full h-full border-none"
                                title="Document Preview"
                            />
                        </div>
                    ) : (
                        <div className="absolute inset-0 overflow-y-auto p-6">
                            <div className="flex items-center gap-2 mb-4">
                                <Sparkles className="w-4 h-4 text-primary" />
                                <span className="text-xs font-medium text-primary uppercase tracking-wider">Extracted Content</span>
                            </div>
                            <div className="bg-slate-50 border border-slate-200 rounded-xl p-6">
                                <pre className="text-sm text-slate-700 font-mono leading-relaxed whitespace-pre-wrap break-words">
                                    {docData.text || 'No extracted text available for this document.'}
                                </pre>
                            </div>
                        </div>
                    )}
                </div>

                {/* Card footer */}
                <div className="flex items-center justify-between px-6 py-3 border-t border-slate-100 bg-slate-50/50 shrink-0">
                    <div className="flex items-center gap-8">
                        <div>
                            <p className="text-[10px] text-slate-400 uppercase tracking-wider mb-0.5">Integrity</p>
                            <p className="text-xs text-slate-600">Secure</p>
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10px] text-slate-400 uppercase tracking-wider mb-0.5">Path</p>
                            <p className="text-xs text-slate-500 truncate max-w-xs font-mono">{docData.path}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-slate-300" />
                        <span className="text-[10px] text-slate-400 uppercase tracking-wider">Vitech Secure</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
