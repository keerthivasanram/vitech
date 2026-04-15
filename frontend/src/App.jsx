import React, { useState, useEffect } from 'react'
import { Sidebar } from './components/Sidebar'
import { Navigate, Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import { Bell, Search, Cpu, User, Brain, Menu, LogOut, ShieldCheck, Zap } from 'lucide-react'
import { useAuth } from './context/AuthContext'
import Dashboard from './pages/Dashboard'
import SearchPage from './pages/Search'
import UploadPage from './pages/Upload'
import PreviewPage from './pages/PreviewPage'
import CadPreview from './pages/CadPreview'
import AdminPanel from './pages/AdminPanel'
import RecentFiles from './pages/RecentFiles'
import ClientsPage from './pages/Clients'
import ProjectsPage from './pages/Projects'
import SettingsPage from './pages/Settings'
import AIChatPage from './pages/AIChat/AIChatPage'
import Login from './pages/Login'

const ProtectedRoute = ({ children }) => {
    const { isAuthenticated, loading } = useAuth();
    const location = useLocation();

    if (loading) return (
        <div className="min-h-screen flex items-center justify-center bg-slate-950">
            <div className="flex flex-col items-center gap-6">
                <div className="w-16 h-16 border-4 border-primary/20 border-t-primary rounded-full animate-spin shadow-lg shadow-primary/20" />
                <p className="text-[10px] font-black text-primary uppercase tracking-[0.4em] animate-pulse">Synchronizing Neural State...</p>
            </div>
        </div>
    );

    if (!isAuthenticated) {
        return <Navigate to="/login" state={{ from: location }} replace />;
    }

    return children;
};

const Header = ({ onMenuClick, isFocusMode }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, logout } = useAuth();
    const isSearch = location.pathname === '/search';
    const isChat = location.pathname === '/ai-chat';

    return (
        <header className={`items-center py-4 border-b border-slate-200/50 flex justify-between px-12 animate-sidebar-in transition-all duration-300 ${
            isFocusMode ? 'mb-4' : 'mb-8'
        }`}>
            {/* Left: Action & Switch */}
            <div className="flex items-center gap-6">
                {isFocusMode && (
                    <button 
                        onClick={onMenuClick}
                        className="p-3 bg-white border border-slate-200 shadow-sm rounded-xl text-slate-500 hover:text-primary hover:border-primary/30 transition-all hover:scale-110 active:scale-95"
                    >
                        <Menu className="w-5 h-5" />
                    </button>
                )}

                <div className="flex items-center p-1 bg-white/80 backdrop-blur-md border border-slate-200 shadow-sm rounded-2xl relative h-10 group/switch hover:border-primary/30 transition-all duration-300">
                    <div 
                        className={`absolute top-1 bottom-1 w-[calc(50%-4px)] bg-primary rounded-xl transition-all duration-300 ease-out shadow-lg shadow-primary/20 ${
                            isChat ? 'left-[calc(50%+2px)]' : 'left-1'
                        } ${!isSearch && !isChat ? 'opacity-0' : 'opacity-100'}`}
                    />
                    <button 
                        onClick={() => navigate('/search')}
                        className={`relative z-10 px-4 flex items-center gap-2 transition-all duration-300 ${
                            isSearch ? 'text-white scale-105' : 'text-slate-500 hover:text-slate-700 hover:scale-105'
                        }`}
                    >
                        <Search className="w-4 h-4" />
                        <span className="text-[9px] font-black uppercase tracking-widest hidden lg:block">Docs</span>
                    </button>
                    <button 
                        onClick={() => navigate('/ai-chat')}
                        className={`relative z-10 px-4 flex items-center gap-2 transition-all duration-300 ${
                            isChat ? 'text-white scale-105' : 'text-slate-500 hover:text-slate-700 hover:scale-105'
                        }`}
                    >
                        <Brain className="w-4 h-4" />
                        <span className="text-[9px] font-black uppercase tracking-widest hidden lg:block">Neural</span>
                    </button>
                </div>
            </div>

            {/* Right: User & Identity */}
            <div className="flex items-center gap-8">
                <div className="flex items-center gap-3">
                    <button className="relative text-slate-400 hover:text-primary transition-all hover:scale-110 active:scale-90 group/bell p-2 bg-slate-50 rounded-xl border border-slate-100">
                        <Bell className="w-5 h-5" />
                        <span className="absolute top-2 right-2 w-2.5 h-2.5 bg-secondary border-2 border-white rounded-full shadow-sm" />
                    </button>
                    <button className="text-slate-400 hover:text-primary transition-all hover:scale-110 active:scale-90 p-2 bg-slate-50 rounded-xl border border-slate-100">
                        <Zap className="w-5 h-5" />
                    </button>
                </div>
                
                <div className="flex items-center gap-4 pl-8 border-l border-slate-200 group/user relative h-12">
                    <div className="text-right flex flex-col justify-center">
                        <p className="text-xs font-black text-slate-900 leading-none group-hover/user:text-primary transition-colors uppercase tracking-tight">{user?.username || 'GUEST'}</p>
                        <p className="text-[9px] text-slate-400 font-bold uppercase tracking-tighter mt-1">{user?.role || 'Awaiting Authorization'}</p>
                    </div>

                    <div className="w-10 h-10 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-center group-hover/user:bg-primary group-hover/user:border-primary transition-all duration-500 shadow-sm overflow-hidden relative">
                         <User className="w-5 h-5 text-primary group-hover/user:text-white transition-all duration-500" />
                    </div>

                    {/* Popover/Dropdown Placeholder logic could go here, but for now just Logout button */}
                    <button 
                        onClick={logout}
                        title="Sever Connection"
                        className="ml-2 p-2.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100 active:scale-90 group/logout"
                    >
                        <LogOut className="w-4 h-4 transition-transform group-hover/logout:translate-x-0.5" />
                    </button>
                </div>
            </div>
        </header>
    );
}

function App() {
    const location = useLocation();
    const isFocusMode = location.pathname === '/ai-chat';
    const isLoginPage = location.pathname === '/login';
    const [isSidebarOpen, setIsSidebarOpen] = useState(!isFocusMode && !isLoginPage);

    // Sync sidebar state when route changes
    useEffect(() => {
        setIsSidebarOpen(!isFocusMode && !isLoginPage);
    }, [isFocusMode, isLoginPage]);

    if (isLoginPage) {
        return (
            <div className="min-h-screen bg-slate-950">
                <Routes>
                    <Route path="/login" element={<Login />} />
                    <Route path="*" element={<Navigate to="/login" replace />} />
                </Routes>
            </div>
        );
    }

    return (
        <div className="flex min-h-screen bg-premium-gradient font-sans selection:bg-primary/20">
            <Sidebar isOpen={isSidebarOpen} />
            
            <main className={`flex-1 transition-all duration-500 ease-in-out ${
                isSidebarOpen ? 'ml-64' : 'ml-0'
            }`}>
                <div className="max-w-[1600px] mx-auto min-h-screen flex flex-col">
                    <Header onMenuClick={() => setIsSidebarOpen(!isSidebarOpen)} isFocusMode={isFocusMode} />
                    <div className={isFocusMode ? 'px-0 pb-0' : 'px-12 pb-12'}>
                        <Routes>
                            <Route path="/" element={<Dashboard />} />
                            <Route path="/search" element={<SearchPage />} />
                            <Route path="/upload" element={<UploadPage />} />
                            <Route path="/preview/:id" element={<PreviewPage />} />
                            <Route path="/cad-preview/:fileId" element={<CadPreview />} />
                            <Route path="/help" element={<div className="p-12 text-center text-slate-500 font-bold uppercase tracking-widest">Help System Offline // Placeholder</div>} />
                            <Route path="/admin" element={<AdminPanel />} />
                            <Route path="/recent" element={<RecentFiles />} />
                            <Route path="/clients" element={<ClientsPage />} />
                            <Route path="/projects" element={<ProjectsPage />} />
                            <Route path="/settings" element={<SettingsPage />} />
                            <Route path="/ai-chat" element={<AIChatPage />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </div>
                </div>
            </main>
        </div>
    );
}

export default App;
