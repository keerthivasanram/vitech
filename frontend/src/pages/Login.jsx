import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ShieldCheck, Target, Database, Lock, ArrowRight, Scan, Fingerprint, Activity } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Login = () => {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const { login } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    // Redirect to where the user was trying to go, or dashboard
    const from = location.state?.from?.pathname || "/";

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!password) {
            setError('Neural Access Key Required');
            return;
        }

        setLoading(true);
        setError('');

        const result = await login(password);
        
        if (result.success) {
            navigate(from, { replace: true });
        } else {
            setError(result.message);
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 relative overflow-hidden font-sans selection:bg-primary/30">
            {/* Background Neural Decorations */}
            <div className="absolute top-0 right-0 w-[800px] h-[800px] bg-primary/5 rounded-full -mr-96 -mt-96 animate-pulse duration-[10000ms] pointer-events-none" />
            <div className="absolute bottom-0 left-0 w-[600px] h-[600px] bg-secondary/5 rounded-full -ml-72 -mb-72 animate-pulse duration-[8000ms] pointer-events-none" />
            
            {/* Grid Overlay */}
            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')] opacity-[0.03] pointer-events-none" />

            {/* Central Portal */}
            <div className="relative w-full max-w-lg z-10 animate-page-in">
                <div className="bg-white/[0.03] backdrop-blur-3xl border border-white/10 rounded-[4rem] p-12 shadow-2xl relative overflow-hidden group">
                    {/* Subtle Internal Glow */}
                    <div className="absolute -top-24 -right-24 w-48 h-48 bg-primary/20 rounded-full blur-[100px] group-hover:bg-primary/30 transition-all duration-1000" />
                    
                    <div className="relative z-10 text-center mb-16">
                        <div className="w-24 h-24 mx-auto mb-8 flex items-center justify-center bg-primary/10 rounded-[2.5rem] border border-primary/20 shadow-[0_0_30px_rgba(88,164,115,0.15)] group-hover:shadow-[0_0_50px_rgba(88,164,115,0.25)] transition-all duration-700">
                            <ShieldCheck className="w-12 h-12 text-primary animate-pulse" />
                        </div>
                        <h1 className="text-4xl font-black text-white tracking-tight uppercase italic drop-shadow-lg">
                            Neural Registry
                        </h1>
                        <p className="text-[10px] text-primary font-black tracking-[0.5em] uppercase mt-4 opacity-80">
                            Authority Verification Required
                        </p>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-8">
                        <div className="space-y-4">
                            <label className="text-[9px] font-black text-slate-500 uppercase tracking-[0.3em] block ml-4">
                                System Access Key
                            </label>
                            <div className="relative group/input">
                                <div className="absolute left-6 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within/input:text-primary transition-colors duration-300">
                                    <Lock className="w-5 h-5" />
                                </div>
                                <input 
                                    type="password" 
                                    value={password} 
                                    onChange={(e) => setPassword(e.target.value)} 
                                    placeholder="••••••••••••" 
                                    className="w-full bg-white/5 border border-white/10 py-6 pl-16 pr-6 text-xl text-white outline-none focus:border-primary/50 focus:bg-white/10 transition-all font-black tracking-[0.5em] rounded-[2rem] shadow-inner placeholder:text-white/10 focus:ring-4 focus:ring-primary/10" 
                                    autoFocus 
                                />
                                <div className="absolute right-6 top-1/2 -translate-y-1/2 flex items-center gap-2 opacity-0 group-focus-within/input:opacity-100 transition-opacity duration-500">
                                    <div className="w-1 h-1 bg-primary rounded-full animate-ping" />
                                    <span className="text-[8px] font-black text-primary uppercase tracking-widest leading-none">Scanning...</span>
                                </div>
                            </div>
                            
                            {error && (
                                <div className="flex items-center gap-3 px-6 py-4 bg-red-500/10 border border-red-500/20 rounded-2xl animate-scale-in">
                                    <Activity className="w-4 h-4 text-red-400" />
                                    <p className="text-[10px] text-red-400 font-black uppercase tracking-widest">{error}</p>
                                </div>
                            )}
                        </div>

                        <button 
                            type="submit" 
                            disabled={loading} 
                            className={`w-full py-6 bg-primary hover:bg-primary-light text-white text-[12px] font-black uppercase tracking-[0.6em] transition-all rounded-[2rem] shadow-[0_20px_40px_rgba(88,164,115,0.2)] hover:shadow-[0_25px_50px_rgba(88,164,115,0.3)] active:scale-[0.98] flex items-center justify-center gap-4 group/btn ${loading ? 'opacity-70 cursor-not-allowed' : ''}`}
                        >
                            {loading ? (
                                <div className="w-6 h-6 border-[3px] border-white/30 border-t-white rounded-full animate-spin" />
                            ) : (
                                <>
                                    <Target className="w-5 h-5 group-hover/btn:scale-125 transition-transform duration-500" />
                                    Authorize Access
                                    <ArrowRight className="w-5 h-5 ml-2 group-hover/btn:translate-x-2 transition-transform duration-500 opacity-50 group-hover/btn:opacity-100" />
                                </>
                            )}
                        </button>
                    </form>

                    <div className="mt-16 pt-8 border-t border-white/5 flex flex-col items-center gap-6">
                        <div className="flex items-center gap-8">
                            <div className="flex items-center gap-2 grayscale group-hover:grayscale-0 transition-all">
                                <Scan className="w-4 h-4 text-primary" />
                                <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest italic">Biometrics Active</span>
                            </div>
                            <div className="flex items-center gap-2 grayscale group-hover:grayscale-0 transition-all delay-75">
                                <Fingerprint className="w-4 h-4 text-secondary" />
                                <span className="text-[8px] font-black text-slate-500 uppercase tracking-widest italic">Neural ID Verified</span>
                            </div>
                        </div>
                        <p className="text-[10px] text-slate-600 font-bold uppercase tracking-[0.3em]">
                            Proprietary Intelligence System <span className="mx-2 text-white/10">|</span> Encrypted Protocol v4.0
                        </p>
                    </div>
                </div>
                
                {/* External Aesthetic Accents */}
                <div className="absolute -left-12 top-1/2 -translate-y-1/2 w-1 h-32 bg-gradient-to-b from-transparent via-primary/40 to-transparent rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />
                <div className="absolute -right-12 top-1/2 -translate-y-1/2 w-1 h-32 bg-gradient-to-b from-transparent via-secondary/40 to-transparent rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-1000" />
            </div>
        </div>
    );
};

export default Login;
