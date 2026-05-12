import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, LogIn, AlertCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import logo from '../assets/logo.png';

const Login = () => {
    const [username, setUsername]   = useState('');
    const [password, setPassword]   = useState('');
    const [showPass,  setShowPass]  = useState(false);
    const [error,     setError]     = useState('');
    const [loading,   setLoading]   = useState(false);
    const { login } = useAuth();
    const navigate  = useNavigate();
    const location  = useLocation();
    const from = location.state?.from?.pathname || '/';

    const handleSubmit = async (e) => {
        e.preventDefault();
        const u = username.trim();
        const p = password.trim();
        if (!u || !p) { setError('Username and password are required'); return; }

        setLoading(true);
        setError('');
        const result = await login(u, p);
        if (result.success) {
            toast.success(`Welcome back, ${u}!`);
            // Role-based redirection logic
            const savedUser = JSON.parse(localStorage.getItem('auth_user') || '{}');
            if (savedUser.role === 'admin') {
                navigate('/admin', { replace: true });
            } else {
                navigate('/', { replace: true });
            }
        } else {
            const msg = result.message || 'Invalid credentials';
            setError(msg);
            toast.error(msg);
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex">
            {/* ── Left: Brand panel ── */}
            <div className="hidden lg:flex lg:w-[42%] flex-col justify-between p-12 bg-gradient-to-br from-slate-50 via-white to-slate-100 border-r border-slate-200">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                        <img src={logo} alt="Vitech" className="w-5 h-5 object-contain" />
                    </div>
                    <span className="text-slate-900 font-semibold text-sm">Vitech</span>
                </div>

                <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 bg-primary/10 border border-primary/20 rounded-full mb-6">
                        <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                        <span className="text-primary text-[11px] font-medium">System Online</span>
                    </div>
                    <h1 className="text-4xl font-bold text-slate-900 leading-tight mb-4">
                        Intelligence<br />Search Platform
                    </h1>
                    <p className="text-slate-500 text-sm leading-relaxed max-w-xs">
                        Unified document intelligence with semantic search, AI analysis, and full‑text retrieval for your technical knowledge base.
                    </p>
                </div>

                <p className="text-slate-400 text-xs">© {new Date().getFullYear()} Vitech Solutions. All rights reserved.</p>
            </div>

            {/* ── Right: Form panel ── */}
            <div className="flex-1 flex items-center justify-center bg-white px-6">
                <div className="w-full max-w-sm animate-page-in">
                    {/* Mobile logo */}
                    <div className="flex items-center gap-3 mb-10 lg:hidden">
                        <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                            <img src={logo} alt="Vitech" className="w-5 h-5 object-contain" />
                        </div>
                        <span className="text-slate-900 font-semibold">Vitech</span>
                    </div>

                    <h2 className="text-2xl font-semibold text-slate-900 mb-1">Welcome back</h2>
                    <p className="text-slate-500 text-sm mb-8">Sign in to your account to continue</p>

                    <form onSubmit={handleSubmit} className="space-y-4">
                        {/* Username */}
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1.5">Username</label>
                            <input
                                type="text"
                                value={username}
                                onChange={e => setUsername(e.target.value)}
                                placeholder="Enter your username"
                                autoFocus
                                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50 transition-all"
                            />
                        </div>

                        {/* Password */}
                        <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1.5">Password</label>
                            <div className="relative">
                                <input
                                    type={showPass ? 'text' : 'password'}
                                    value={password}
                                    onChange={e => setPassword(e.target.value)}
                                    placeholder="Enter your password"
                                    className="w-full bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary/50 transition-all"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPass(p => !p)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors"
                                >
                                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        {/* Error */}
                        {error && (
                            <div className="flex items-center gap-2.5 px-4 py-3 bg-red-50 border border-red-200 rounded-lg animate-scale-in">
                                <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
                                <p className="text-sm text-red-600">{error}</p>
                            </div>
                        )}

                        {/* Submit */}
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full flex items-center justify-center gap-2 bg-primary hover:bg-primary-hover disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm rounded-lg py-2.5 transition-colors mt-2"
                        >
                            {loading ? (
                                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            ) : (
                                <>
                                    <LogIn className="w-4 h-4" />
                                    Sign in
                                </>
                            )}
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
};

export default Login;
