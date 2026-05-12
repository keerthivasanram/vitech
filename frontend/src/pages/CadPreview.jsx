import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Layers, Download, ExternalLink, ArrowLeft, Loader2, ServerCrash, CheckCircle } from 'lucide-react';
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig';

const CadPreview = () => {
    const { fileId } = useParams();
    const navigate = useNavigate();

    const [fileData, setFileData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [openStatus, setOpenStatus] = useState(null); // null | 'opening' | 'success' | 'failed'

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
    };

    const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    useEffect(() => {
        const fetchAsset = async () => {
            try {
                const res = await fetch(getApiUrl(`/api/asset/${fileId}`), { headers: authHeaders });
                if (!res.ok) throw new Error('Asset not found');
                const data = await res.json();
                setFileData(data);
            } catch (err) {
                console.error(err);
                setError('Failed to fetch CAD asset details.');
            } finally {
                setLoading(false);
            }
        };
        fetchAsset();
    }, [fileId]);

    const getResolvedFileUrl = (url) =>
        url && url.startsWith('/') ? getApiUrl(url) : url;

    const getSoftwareName = (name) => {
        const ext = (name || '').split('.').pop().toLowerCase();
        if (['dwg', 'dxf'].includes(ext)) return 'AutoCAD';
        if (['sldprt', 'sldasm', 'slddrw'].includes(ext)) return 'SolidWorks';
        if (['ipt', 'iam'].includes(ext)) return 'Autodesk Inventor';
        if (['step', 'stp', 'iges', 'igs', 'stl', 'obj'].includes(ext)) return 'CAD Viewer';
        return 'Default CAD App';
    };

    const handleOpenLocal = async () => {
        if (!fileData) return;

        if (fileData.localPath) {
            setOpenStatus('opening');
            try {
                const res = await fetch(getApiUrl('/api/upload/open-local'), {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', ...authHeaders },
                    body: JSON.stringify({ filePath: fileData.localPath })
                });
                const contentType = res.headers.get('content-type') || '';
                if (contentType.includes('application/json')) {
                    const result = await res.json();
                    if (result.success) {
                        setOpenStatus('success');
                    } else {
                        setOpenStatus('failed');
                        window.open(getResolvedFileUrl(fileData.fileUrl), '_blank');
                    }
                } else {
                    // Remote: server streamed the file — trigger browser download
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = fileData.localPath.split(/[\\/]/).pop();
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(url), 5000);
                    setOpenStatus('success');
                }
                setTimeout(() => setOpenStatus(null), 3000);
            } catch {
                setOpenStatus('failed');
                window.open(getResolvedFileUrl(fileData.fileUrl), '_blank');
                setTimeout(() => setOpenStatus(null), 3000);
            }
        } else {
            window.open(getResolvedFileUrl(fileData.fileUrl), '_blank');
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4">
                <Loader2 className="w-8 h-8 text-primary animate-spin" />
                <p className="text-xs text-slate-500 uppercase tracking-wider">Locating asset…</p>
            </div>
        );
    }

    if (error || !fileData) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-center p-8">
                <ServerCrash className="w-12 h-12 text-red-500 mb-4" />
                <h1 className="text-lg font-semibold text-slate-900 mb-2">Asset Not Found</h1>
                <p className="text-sm text-slate-500 mb-6 max-w-sm">{error}</p>
                <button onClick={() => navigate(-1)} className="px-5 py-2 bg-white border border-slate-200 text-slate-600 hover:text-slate-900 text-sm rounded-lg transition-colors shadow-sm">
                    Go Back
                </button>
            </div>
        );
    }

    const { fileName, fileUrl, type, metadata } = fileData;
    const softwareName = getSoftwareName(fileName);

    return (
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-8 animate-page-in relative">
            {/* Back button */}
            <button
                onClick={() => navigate(-1)}
                className="fixed top-6 left-6 flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 text-slate-500 hover:text-slate-900 rounded-lg text-xs transition-colors z-10 shadow-sm"
            >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
            </button>

            {/* Main card */}
            <div className="w-full max-w-md premium-card p-8 text-center">
                {/* Icon */}
                <div className="w-20 h-20 bg-orange-50 border border-orange-200 rounded-2xl flex items-center justify-center mx-auto mb-6">
                    <Layers className="w-10 h-10 text-orange-500" />
                </div>

                {/* File name */}
                <h1 className="text-lg font-semibold text-slate-900 mb-4 break-words px-2">{fileName}</h1>

                {/* Badges */}
                <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
                    <span className="px-3 py-1 bg-orange-50 border border-orange-200 text-orange-600 text-xs rounded-full">
                        {type || 'CAD'} File
                    </span>
                    <span className="px-3 py-1 bg-slate-100 border border-slate-200 text-slate-600 text-xs rounded-full">
                        {metadata?.client || 'Internal'}
                    </span>
                    <span className="px-3 py-1 bg-slate-100 border border-slate-200 text-slate-600 text-xs rounded-full">
                        {metadata?.project || 'General'}
                    </span>
                </div>

                {/* Action buttons */}
                <div className="space-y-3">
                    {/* Open in software */}
                    <div>
                        <button
                            onClick={handleOpenLocal}
                            disabled={openStatus === 'opening'}
                            className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-primary hover:bg-primary-hover text-white text-sm font-medium rounded-xl transition-all disabled:opacity-60"
                        >
                            {openStatus === 'opening' ? (
                                <><Loader2 className="w-4 h-4 animate-spin" /> Opening…</>
                            ) : openStatus === 'success' ? (
                                <><CheckCircle className="w-4 h-4" /> Opened in {softwareName}</>
                            ) : (
                                <><ExternalLink className="w-4 h-4" /> Open in {softwareName}</>
                            )}
                        </button>
                        <p className="text-xs text-slate-400 mt-1.5 text-center">
                            {isLocalhost
                                ? `Opens directly using ${softwareName} on this machine`
                                : `Downloads file — open from Downloads with ${softwareName}`}
                        </p>
                    </div>

                    {/* Download */}
                    <a
                        href={getResolvedFileUrl(fileUrl)}
                        download={fileName}
                        className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-600 text-sm font-medium rounded-xl transition-colors"
                    >
                        <Download className="w-4 h-4" />
                        Download File
                    </a>
                </div>
            </div>
        </div>
    );
};

export default CadPreview;
