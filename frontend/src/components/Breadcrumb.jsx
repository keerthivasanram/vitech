import React from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

/**
 * Clickable breadcrumb. Each segment receives a `to` (Link path) or an `onClick`.
 *
 *   segments: [
 *     { label: 'Clients',  to: '/clients' },
 *     { label: 'ELGI',     to: '/clients/ELGI' },
 *     { label: 'Drawings', to: '/clients/ELGI/folder/abc' },
 *     { label: 'GA',       current: true }
 *   ]
 */
const Breadcrumb = ({ segments = [] }) => {
    if (!segments || segments.length === 0) return null;
    return (
        <nav className="flex items-center gap-1 text-sm overflow-x-auto whitespace-nowrap py-1">
            {segments.map((seg, i) => {
                const isLast = i === segments.length - 1;
                const cls = isLast
                    ? 'font-semibold text-slate-900'
                    : 'text-slate-500 hover:text-primary transition-colors';
                return (
                    <React.Fragment key={`${seg.label}-${i}`}>
                        {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-300 shrink-0" />}
                        {isLast || !seg.to ? (
                            <span className={cls + ' flex items-center gap-1.5'}>
                                {i === 0 && <Home className="w-3.5 h-3.5" />}
                                {seg.label}
                            </span>
                        ) : (
                            <Link to={seg.to} className={cls + ' flex items-center gap-1.5'}>
                                {i === 0 && <Home className="w-3.5 h-3.5" />}
                                {seg.label}
                            </Link>
                        )}
                    </React.Fragment>
                );
            })}
        </nav>
    );
};

export default Breadcrumb;
