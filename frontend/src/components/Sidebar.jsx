import {
    LayoutDashboard,
    Search,
    Clock,
    Upload,
    Users,
    Settings,
    ShieldCheck,
    HelpCircle,
    LogOut,
    User as UserIcon,
    FolderKanban
} from 'lucide-react';
import logo from '../assets/logo.png';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const NavItem = ({ icon: Icon, label, active, onClick, danger = false }) => (
    <button
        onClick={onClick}
        className={`relative flex items-center w-full gap-4 px-6 py-[18px] text-[15px] font-medium transition-all duration-200 ${
            active
                ? 'text-primary bg-primary/[0.08]'
                : danger
                    ? 'text-red-400 hover:text-red-300 hover:bg-red-500/[0.07]'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-white/[0.04]'
        }`}
    >
        {/* Full-height left accent bar on active */}
        {active && (
            <span className="absolute left-0 inset-y-0 w-[3px] bg-primary rounded-r-sm" />
        )}
        <Icon
            className={`w-5 h-5 shrink-0 transition-colors duration-200 ${
                active ? 'text-primary' : danger ? 'text-red-400' : 'text-slate-500'
            }`}
            strokeWidth={active ? 2.2 : 1.8}
        />
        <span className="leading-none">{label}</span>
    </button>
);

const SectionDivider = () => (
    <div className="h-px bg-white/[0.07] my-1" />
);

export const Sidebar = ({ isOpen }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const { user, logout } = useAuth();
    const path = location.pathname;
    const isAdmin = user?.role === 'admin';

    return (
        <div className={`fixed inset-y-0 left-0 flex flex-col w-60 glass-sidebar z-50 transition-transform duration-300 ease-in-out ${
            isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}>

            {/* ── Logo ── */}
            <div className="relative overflow-hidden px-5 pt-6 pb-5 group cursor-default">
                <div className="absolute -top-10 -left-10 w-40 h-40 rounded-full bg-primary/10 blur-3xl pointer-events-none" />
                <div className="relative overflow-hidden flex items-center justify-center">
                    <img
                        src={logo}
                        alt="Vitech"
                        className="w-full h-auto max-h-[72px] object-contain relative z-10 mix-blend-screen brightness-150 contrast-150 saturate-[1.2] group-hover:scale-105 transition-transform duration-500 select-none"
                    />
                    <div className="shimmer-sweep opacity-40" />
                </div>
            </div>

            <SectionDivider />

            {/* ── Main nav ── */}
            <nav className="flex-1 overflow-y-auto custom-scrollbar">
                <NavItem icon={LayoutDashboard} label="Home"     active={path === '/'}         onClick={() => navigate('/')} />
                <NavItem icon={Search}          label="Search"   active={path === '/search'}   onClick={() => navigate('/search')} />
                <NavItem icon={Clock}           label="Recent"   active={path === '/recent'}   onClick={() => navigate('/recent')} />
                <NavItem icon={Upload}          label="Upload"   active={path === '/upload'}   onClick={() => navigate('/upload')} />

                <SectionDivider />

                <NavItem icon={Users}        label="Clients"  active={path.startsWith('/clients')}  onClick={() => navigate('/clients')} />
                <NavItem icon={FolderKanban} label="Projects" active={path.startsWith('/projects')} onClick={() => navigate('/projects')} />

                {isAdmin && (
                    <NavItem icon={ShieldCheck} label="Admin" active={path === '/admin'} onClick={() => navigate('/admin')} />
                )}
            </nav>

            <SectionDivider />

            {/* ── System links ── */}
            <div>
                <NavItem icon={Settings}   label="Settings" active={path === '/settings'} onClick={() => navigate('/settings')} />
                <NavItem icon={HelpCircle} label="Help"     active={path === '/help'}     onClick={() => navigate('/help')} />
            </div>

            {/* ── User profile ── */}
            <div className="border-t border-white/[0.07] px-4 py-4 flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-transparent border-2 border-primary/60 flex items-center justify-center shrink-0">
                    <UserIcon className="w-5 h-5 text-primary" />
                </div>
                <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-white truncate leading-none">
                        {user?.username || 'Guest'}
                    </p>
                    <p className="text-[12px] text-slate-500 capitalize mt-1 leading-none">{user?.role || 'visitor'}</p>
                </div>
                <button
                    onClick={logout}
                    className="p-1.5 text-slate-500 hover:text-red-400 transition-all duration-200 rounded-md hover:bg-red-500/10"
                    title="Sign out"
                >
                    <LogOut className="w-4 h-4" />
                </button>
            </div>
        </div>
    );
};
