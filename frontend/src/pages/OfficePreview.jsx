import React, { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FileText, Download, ExternalLink, ArrowLeft, Loader2, CheckCircle, ServerCrash } from 'lucide-react';
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig';

// Office file preview page — same layout as CadPreview but for Word / Excel / PowerPoint.
// Receives file metadata via navigation state (name, path, client, project) so no extra
// API fetch is needed. On remote (ngrok) clients the open action triggers a download to
// the user's Downloads folder; locally it opens the file in the native Office app.
const OfficePreview = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const fileData = location.state || {};

    const [openStatus, setOpenStatus] = useState(null); // null | 'opening' | 'success' | 'failed'

    const authHeaders = {
        ...NGROK_HEADERS,
        'Authorization': `Bearer ${localStorage.getItem('auth_token')}`
    };

    const isLocalhost = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';

    // Detect Office software based on extension
    const getSoftwareName = (name) => {
        const ext = (name || '').split('.').pop().toLowerCase();
        if (['xlsx', 'xls', 'csv'].includes(ext)) return 'Excel';
        if (['docx', 'doc'].includes(ext))        return 'Word';
        if (['pptx', 'ppt'].includes(ext))        return 'PowerPoint';
        return 'Office';
    };

    const getBadgeLabel = (name) => {
        const ext = (name || '').split('.').pop().toLowerCase();
        if (['xlsx', 'xls'].includes(ext)) return 'Excel File';
        if (['docx', 'doc'].includes(ext)) return 'Word File';
        if (['pptx', 'ppt'].includes(ext)) return 'PowerPoint File';
        if (ext === 'csv')                 return 'CSV File';
        return 'Office File';
    };

    const handleOpenLocal = async () => {
        if (!fileData?.path) return;
        setOpenStatus('opening');
        try {
            const res = await fetch(getApiUrl('/api/upload/open-local'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders },
                body: JSON.stringify({ filePath: fileData.path })
            });
            const contentType = res.headers.get('content-type') || '';
            if (contentType.includes('application/json')) {
                const result = await res.json();
                if (result.success) {
                    setOpenStatus('success');
                } else {
                    setOpenStatus('failed');
                    alert(result.error || 'Failed to open file');
                }
            } else {
                // Remote (ngrok / LAN): backend streamed the file — trigger download
                const blob = await res.blob();
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = fileData.name || fileData.path.split(/[\\/]/).pop();
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                setTimeout(() => URL.revokeObjectURL(url), 5000);
                setOpenStatus('success');
            }
            setTimeout(() => setOpenStatus(null), 3000);
        } catch (err) {
            console.error('[OFFICE_OPEN_ERROR]', err);
            setOpenStatus('failed');
            setTimeout(() => setOpenStatus(null), 3000);
        }
    };

    const handleDownload = async () => {
        if (!fileData?.path) return;
        try {
            const res = await fetch(getApiUrl('/api/upload/open-local'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...authHeaders },
                body: JSON.stringify({ filePath: fileData.path })
            });
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileData.name || fileData.path.split(/[\\/]/).pop();
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            setTimeout(() => URL.revokeObjectURL(url), 5000);
        } catch (err) {
            console.error('[OFFICE_DOWNLOAD_ERROR]', err);
        }
    };

    if (!fileData?.path) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-center p-8">
                <ServerCrash className="w-12 h-12 text-red-500 mb-4" />
                <h1 className="text-lg font-semibold text-slate-900 mb-2">File Not Found</h1>
                <p className="text-sm text-slate-500 mb-6 max-w-sm">
                    No file data was passed to the preview page. Open this file from the search results instead.
                </p>
                <button
                    onClick={() => navigate(-1)}
                    className="px-5 py-2 bg-white border border-slate-200 text-slate-600 hover:text-slate-900 text-sm rounded-lg transition-colors shadow-sm"
                >
                    Go Back
                </button>
            </div>
        );
    }

    const softwareName = getSoftwareName(fileData.name);
    const badgeLabel = getBadgeLabel(fileData.name);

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
                <div className="w-20 h-20 bg-blue-50 border border-blue-200 rounded-2xl flex items-center justify-center mx-auto mb-6">
                    <FileText className="w-10 h-10 text-blue-500" />
                </div>

                {/* File name */}
                <h1 className="text-lg font-semibold text-slate-900 mb-4 break-words px-2">{fileData.name}</h1>

                {/* Badges */}
                <div className="flex flex-wrap items-center justify-center gap-2 mb-8">
                    <span className="px-3 py-1 bg-blue-50 border border-blue-200 text-blue-600 text-xs rounded-full">
                        {badgeLabel}
                    </span>
                    <span className="px-3 py-1 bg-slate-100 border border-slate-200 text-slate-600 text-xs rounded-full">
                        {fileData.client || 'Internal'}
                    </span>
                    <span className="px-3 py-1 bg-slate-100 border border-slate-200 text-slate-600 text-xs rounded-full">
                        {fileData.project || 'General'}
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
                    <button
                        onClick={handleDownload}
                        className="w-full flex items-center justify-center gap-2 px-5 py-3 bg-slate-50 border border-slate-200 hover:border-slate-300 text-slate-600 text-sm font-medium rounded-xl transition-colors"
                    >
                        <Download className="w-4 h-4" />
                        Download File
                    </button>
                </div>
            </div>
        </div>
    );
};

export default OfficePreview;
