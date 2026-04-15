import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Layers, Download, ExternalLink, ArrowLeft, Loader2, ServerCrash } from 'lucide-react';
import { getApiUrl } from '../config/apiConfig';

const CadPreview = () => {
    const { fileId } = useParams();
    const navigate = useNavigate();
    
    const [fileData, setFileData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        const fetchAsset = async () => {
            try {
                const res = await fetch(getApiUrl(`/api/asset/${fileId}`));
                if (!res.ok) {
                    throw new Error('Asset not found');
                }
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

    if (loading) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center">
                <Loader2 className="w-12 h-12 text-primary animate-spin mb-4" />
                <p className="text-sm font-bold text-slate-500 uppercase tracking-widest">Locating Asset Data...</p>
            </div>
        );
    }

    if (error || !fileData) {
        return (
            <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center text-center p-6">
                <ServerCrash className="w-16 h-16 text-rose-500 mb-6" />
                <h1 className="text-2xl font-black text-slate-800 mb-2">Asset Resolution Failed</h1>
                <p className="text-slate-500 mb-8 max-w-md">{error}</p>
                <button onClick={() => navigate(-1)} className="px-6 py-3 bg-white border border-slate-200 text-slate-700 font-bold uppercase tracking-widest text-xs rounded-xl shadow-sm hover:border-slate-300">
                    Go Back
                </button>
            </div>
        );
    }

    const { fileName, fileUrl, type, metadata } = fileData;

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex flex-col items-center justify-center p-4 sm:p-8 animate-page-in">
            {/* Background Decor */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-orange-500/5 blur-[120px] rounded-full" />
                <div className="absolute bottom-1/4 right-1/4 w-[500px] h-[500px] bg-primary/5 blur-[150px] rounded-full" />
            </div>

            {/* Back Button positioned uniquely */}
            <button 
                onClick={() => navigate(-1)}
                className="absolute top-8 left-8 flex items-center gap-2 px-4 py-2 bg-white/50 backdrop-blur-md border border-slate-200 rounded-xl text-slate-600 hover:text-primary hover:border-primary/50 transition-all z-10 text-xs font-bold uppercase tracking-widest shadow-sm"
            >
                <ArrowLeft className="w-4 h-4" />
                Return to Directory
            </button>

            <div className="w-full max-w-2xl bg-white/90 backdrop-blur-xl border border-slate-200 shadow-2xl rounded-[3rem] p-8 sm:p-12 relative z-10 text-center animate-scale-in">
                {/* Hero Icon */}
                <div className="w-24 h-24 sm:w-32 sm:h-32 bg-orange-50 rounded-[2rem] flex items-center justify-center mx-auto mb-8 shadow-inner border border-orange-100 relative">
                    <div className="absolute inset-0 bg-gradient-to-tr from-orange-500/10 to-transparent rounded-[2rem]" />
                    <Layers className="w-12 h-12 sm:w-16 sm:h-16 text-orange-500" />
                </div>

                {/* Primary Metadata */}
                <h1 className="text-2xl sm:text-4xl font-black text-slate-900 mb-4 tracking-tight break-words">
                    {fileName}
                </h1>

                <div className="flex flex-wrap items-center justify-center gap-3 mb-10">
                    <span className="px-4 py-1.5 bg-orange-100 text-orange-600 text-[10px] sm:text-xs font-black uppercase tracking-widest rounded-full border border-orange-200">
                        {type || 'CAD'} System File
                    </span>
                    <span className="px-4 py-1.5 bg-slate-100 text-slate-600 text-[10px] sm:text-xs font-black uppercase tracking-widest rounded-full border border-slate-200">
                        Client: {metadata?.client || 'Internal'}
                    </span>
                    <span className="px-4 py-1.5 bg-slate-100 text-slate-600 text-[10px] sm:text-xs font-black uppercase tracking-widest rounded-full border border-slate-200">
                        Project: {metadata?.project || 'General'}
                    </span>
                </div>

                {/* Direct Action Buttons - per user request */}
                <div className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full px-4 sm:px-0">
                    <div className="flex flex-col gap-2 w-full sm:w-auto">
                        <button 
                            onClick={() => window.open(fileUrl, "_blank")}
                            className="w-full sm:w-auto flex items-center justify-center gap-3 px-8 py-4 bg-slate-900 hover:bg-slate-800 text-white text-sm font-black uppercase tracking-widest border border-slate-700 rounded-2xl shadow-[0_10px_30px_rgba(15,23,42,0.2)] hover:-translate-y-1 transition-all"
                        >
                            <ExternalLink className="w-5 h-5 flex-shrink-0" />
                            Open in AutoCAD
                        </button>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest max-w-[250px] mx-auto text-center mt-1">
                            Requires AutoCAD or compatible CAD software installed
                        </p>
                    </div>

                    <div className="flex flex-col gap-2 w-full sm:w-auto mt-4 sm:mt-0">
                        <a 
                            href={fileUrl} 
                            download={fileName}
                            className="w-full sm:w-auto flex items-center justify-center gap-3 px-8 py-4 bg-orange-500 hover:bg-orange-600 text-white text-sm font-black uppercase tracking-widest border border-orange-400 rounded-2xl shadow-[0_10px_30px_rgba(249,115,22,0.3)] hover:-translate-y-1 transition-all"
                        >
                            <Download className="w-5 h-5 flex-shrink-0" />
                            Download File
                        </a>
                        {/* Empty spacing block to align naturally with the note beside it */}
                        <p className="text-[9px] text-transparent font-bold uppercase tracking-widest max-w-[250px] mx-auto text-center mt-1 select-none hidden sm:block">
                            Local Storage Download
                        </p>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default CadPreview;
