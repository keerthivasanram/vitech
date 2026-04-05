import React, { createContext, useContext, useState, useEffect } from 'react';
import { getApiUrl } from '../config/apiConfig';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Check for existing session
        const token = localStorage.getItem('admin_auth');
        const savedUser = localStorage.getItem('admin_user');
        
        if (token && savedUser) {
            setIsAuthenticated(true);
            setUser(JSON.parse(savedUser));
        } else {
            // Default to Guest mode for relaxation policy
            setIsAuthenticated(true);
            setUser({
                id: 'guest-01',
                username: 'GUEST',
                role: 'Visitor'
            });
        }
        setLoading(false);
    }, []);

    const login = async (password) => {
        try {
            const response = await fetch(getApiUrl('/api/login'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ password })
            });
            
            const data = await response.json();
            
            if (data.success) {
                const userData = {
                    id: 'admin-01',
                    username: 'user1',
                    role: 'System Administrator',
                    token: data.token
                };
                
                localStorage.setItem('admin_auth', data.token);
                localStorage.setItem('admin_user', JSON.stringify(userData));
                
                setUser(userData);
                setIsAuthenticated(true);
                return { success: true };
            } else {
                return { success: false, message: data.message || 'Access Denied' };
            }
        } catch (err) {
            return { success: false, message: 'Neural Link Failure: Backend Unreachable' };
        }
    };

    const logout = () => {
        localStorage.removeItem('admin_auth');
        localStorage.removeItem('admin_user');
        setUser(null);
        setIsAuthenticated(false);
    };

    return (
        <AuthContext.Provider value={{ user, isAuthenticated, loading, login, logout }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
};
