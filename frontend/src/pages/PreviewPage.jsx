import React, { useEffect, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { getApiUrl } from '../config/apiConfig';
import { FileText, ArrowLeft, Shield, ExternalLink, Sparkles } from "lucide-react";

export default function PreviewPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [docData, setDocData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [viewMode, setViewMode] = useState('original'); // 'original' or 'neural'

  useEffect(() => {
    fetch(getApiUrl(`/api/preview/${id}`))
      .then(res => {
          if (!res.ok) throw new Error('Neural extraction link failed');
          return res.json();
      })
      .then(res => {
        setDocData(res);
        setLoading(false);
      })
      .catch(err => {
        console.error(err);
        setError(err.message);
        setLoading(false);
      });
  }, [id]);

  if (loading) {
      return (
          <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 gap-6">
              <div className="w-16 h-16 border-4 border-primary/20 border-t-primary rounded-full animate-spin" />
              <p className="text-[10px] text-primary font-black uppercase tracking-[0.5em] animate-pulse">Initializing Neural Link...</p>
          </div>
      );
  }

  if (error || !docData) {
      return (
          <div className="flex flex-col items-center justify-center min-h-screen bg-slate-50 gap-6 p-12 text-center">
              <Shield className="w-12 h-12 text-red-500 opacity-50 mb-4" />
              <h2 className="text-2xl font-black text-slate-800 uppercase tracking-tighter">Access Denied / Not Found</h2>
              <p className="text-slate-500 text-xs font-bold uppercase tracking-widest max-w-md">{error || "Document not found"}</p>
              <button 
                onClick={() => navigate(-1)}
                className="mt-8 px-8 py-3 bg-white border border-slate-200 text-[10px] font-black uppercase tracking-widest text-slate-500 hover:text-slate-900 hover:bg-slate-50 hover:border-slate-300 shadow-sm transition-all rounded-xl"
              >
                  Return to Dashboard
              </button>
          </div>
      );
  }

  const searchParams = new URLSearchParams(location.search);
  const searchQuery = searchParams.get('search');

  let fileUrl = getApiUrl(`/api/upload/preview?path=${encodeURIComponent(docData.path)}`);
  if (searchQuery && docData.name.toLowerCase().endsWith('.pdf')) {
      fileUrl += `#search=${encodeURIComponent(searchQuery)}`;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-600 p-6 md:p-12 animate-page-in">
      <div className="max-w-6xl mx-auto px-4">
          <div className="flex items-center justify-between mb-8">
            <button 
              onClick={() => navigate(-1)}
              className="flex items-center gap-2 text-[10px] font-black text-slate-500 hover:text-primary transition-all uppercase tracking-[0.3em] group"
            >
                <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                Back to Console
            </button>

            <div className="flex bg-white border border-slate-200 rounded-xl p-1 shadow-sm">
                <button 
                  onClick={() => setViewMode('original')}
                  className={`px-6 py-2 text-[9px] font-black uppercase tracking-widest rounded-lg transition-all ${viewMode === 'original' ? 'bg-primary text-white shadow-md shadow-primary/20' : 'text-slate-400 hover:bg-slate-50'}`}
                >
                  Original Identity
                </button>
                <button 
                  onClick={() => setViewMode('neural')}
                  className={`px-6 py-2 text-[9px] font-black uppercase tracking-widest rounded-lg transition-all ${viewMode === 'neural' ? 'bg-primary text-white shadow-md shadow-primary/20' : 'text-slate-400 hover:bg-slate-50'}`}
                >
                  Neural Extraction
                </button>
            </div>
          </div>

          <div className="premium-card glass-panel bg-white/80 border border-slate-200 shadow-xl relative overflow-hidden flex flex-col min-h-[80vh] rounded-[2.5rem]">
              <div className="neural-scanline" />
                <div className="flex items-center justify-between px-12 py-4 border-b border-slate-100 bg-slate-50/50">
                    <div className="flex items-center gap-6">
                        <div className="w-10 h-10 bg-primary/10 flex items-center justify-center border border-primary/20 rounded-xl">
                            <FileText className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                            <h2 className="text-lg font-black text-slate-800 uppercase tracking-tighter leading-none mb-1.5">{docData.name}</h2>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest flex items-center gap-2">
                                <span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse" />
                                {viewMode === 'original' ? 'NATIVE ASSET VIEW' : 'NEURAL INTELLIGENCE STREAM'}
                            </p>
                        </div>
                    </div>
                    <button 
                        onClick={() => window.open(fileUrl, '_blank')}
                        className="p-3.5 bg-white border border-slate-200 text-slate-400 hover:text-primary hover:border-primary/30 transition-all rounded-xl shadow-sm hover:shadow-md"
                    >
                        <ExternalLink className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex-1 relative bg-slate-100/30">
                    {viewMode === 'original' ? (
                        <div className="w-full h-full min-h-[60vh]">
                            <iframe 
                                src={fileUrl} 
                                className="w-full h-full border-none min-h-[70vh] bg-white" 
                                title="Original Document"
                            />
                        </div>
                    ) : (
                        <div className="p-12 animate-fade-in">
                            <div className="prose prose-slate max-w-none">
                                <div className="flex items-center gap-3 mb-8">
                                    <Sparkles className="w-4 h-4 text-primary" />
                                    <span className="text-[10px] font-black text-primary uppercase tracking-[0.4em]">Decentralized Extraction Report</span>
                                </div>
                                <pre className="text-slate-800 font-medium leading-relaxed whitespace-pre-wrap font-mono text-sm border-l-2 border-primary/30 pl-8 py-4 bg-white rounded-2xl shadow-sm border border-slate-100 italic">
                                    {docData.text || "No extraction data available for this neural resource."}
                                </pre>
                            </div>
                        </div>
                    )}
                </div>

                <div className="px-12 py-3 bg-slate-50/50 border-t border-slate-100 flex items-center justify-between">
                    <div className="flex items-center gap-12">
                        <div>
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Integrity</p>
                            <p className="text-[10px] font-black text-slate-900 uppercase tracking-widest">100% Secure</p>
                        </div>
                        <div>
                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">Path</p>
                            <p className="text-[10px] font-black text-slate-500 uppercase tracking-tighter italic truncate max-w-xs">{docData.path}</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <Shield className="w-4 h-4 text-primary opacity-30" />
                        <span className="text-[9px] font-black text-slate-400 uppercase tracking-[0.3em]">Vynex Encrypted Node</span>
                    </div>
                </div>
          </div>
      </div>
    </div>
  );
}
