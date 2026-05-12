import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/**
 * Role-Based Protected Route
 * Checks if user is authenticated and if they have required role
 */
const RoleProtectedRoute = ({ children, allowedRoles = [] }) => {
    const { user, isAuthenticated, loading } = useAuth();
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

    // If allowedRoles is empty, any authenticated user can enter
    if (allowedRoles.length === 0) {
        return children;
    }

    // Check if user has one of the allowed roles
    if (!allowedRoles.includes(user.role)) {
        // Redirect to dashboard if not authorized for this specific role
        return <Navigate to="/" replace />;
    }

    return children;
};

export default RoleProtectedRoute;
