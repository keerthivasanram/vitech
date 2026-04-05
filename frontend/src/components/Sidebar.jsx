import { 
    LayoutDashboard, 
    Search, 
    Clock, 
    Upload,
    Users, 
    Layers, 
    Settings, 
    ShieldCheck,
    HelpCircle
} from 'lucide-react';
import logo from '../assets/logo.png';
import { useNavigate, useLocation } from 'react-router-dom';

const NavItem = ({ icon: Icon, label, active, onClick }) => (
    <button
        onClick={onClick}
        className={`flex items-center w-full gap-4 px-8 py-5 text-sm font-bold transition-all duration-500 border-l-[3px] group relative overflow-hidden ${active
            ? "bg-primary/10 text-primary border-primary"
            : "text-slate-500 border-transparent hover:text-slate-100 hover:bg-white/5"
            }`}
    >
        <div className={`relative transition-all duration-500 flex items-center gap-4 ${active ? 'translate-x-1' : 'group-hover:translate-x-2'}`}>
            <Icon 
                className={`w-5 h-5 transition-all duration-500 ${active ? "text-primary" : "text-slate-500 group-hover:text-primary"}`} 
                strokeWidth={active ? 2.5 : 2}
            />
            <span className={`transition-all duration-500 tracking-tight ${active ? 'font-black' : 'font-bold'}`}>
                {label}
            </span>
        </div>
    </button>
);

export const Sidebar = ({ isOpen }) => {
    const navigate = useNavigate();
    const location = useLocation();
    const activeTab = location.pathname;

    return (
        <div className={`fixed inset-y-0 left-0 flex flex-col w-64 glass-sidebar z-50 transition-transform duration-500 ease-in-out ${
            isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}>
            <div className="p-8 pb-4 group cursor-default">
                <div className="w-full flex items-center justify-center relative overflow-hidden p-2">
                    <img 
                        src={logo} 
                        alt="Company Logo" 
                        className="w-[100%] h-auto object-contain relative z-10 mix-blend-screen brightness-150 contrast-150 saturate-[1.2] hover:scale-105 transition-transform duration-500" 
                    />
                    <div className="shimmer-sweep opacity-40" />
                </div>
            </div>

            <div className="flex-1 overflow-y-auto pt-4 px-2 space-y-1">
                <NavItem icon={LayoutDashboard} label="Home" active={activeTab === '/'} onClick={() => navigate('/')} />
                <NavItem icon={Search} label="Search" active={activeTab === '/search'} onClick={() => navigate('/search')} />
                <NavItem icon={Clock} label="Recent" active={activeTab === '/recent'} onClick={() => navigate('/recent')} />
                <NavItem icon={Upload} label="Upload" active={activeTab === '/upload'} onClick={() => navigate('/upload')} />
                <NavItem icon={Users} label="Clients" active={activeTab === '/clients'} onClick={() => navigate('/clients')} />
                <NavItem icon={Layers} label="Projects" active={activeTab === '/projects'} onClick={() => navigate('/projects')} />
                <NavItem icon={ShieldCheck} label="Admin" active={activeTab === '/admin'} onClick={() => navigate('/admin')} />
            </div>

            <div className="p-4 border-t border-white/5 space-y-1">
                <NavItem icon={Settings} label="Settings" active={activeTab === '/settings'} onClick={() => navigate('/settings')} />
                <NavItem icon={HelpCircle} label="Help" active={activeTab === '/help'} onClick={() => navigate('/help')} />
            </div>
        </div>
    );
};
