import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { getApiUrl, NGROK_HEADERS } from '../config/apiConfig';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [loading, setLoading] = useState(true);

    const clearSession = useCallback(() => {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_user');
        setUser(null);
        setIsAuthenticated(false);
    }, []);

    useEffect(() => {
        const token = localStorage.getItem('auth_token');
        const savedUser = localStorage.getItem('auth_user');

        if (token && savedUser) {
            // Decode JWT to check expiry without a library
            try {
                const payload = JSON.parse(atob(token.split('.')[1]));
                if (payload.exp && payload.exp * 1000 < Date.now()) {
                    clearSession(); // Token already expired — clear immediately
                } else {
                    setIsAuthenticated(true);
                    setUser(JSON.parse(savedUser));
                }
            } catch {
                clearSession();
            }
        } else {
            setIsAuthenticated(false);
            setUser(null);
        }
        setLoading(false);
    }, [clearSession]);

    const login = async (username, password) => {
        const trimmedUsername = username.trim();
        try {
            const response = await fetch(getApiUrl('/api/auth/login'), {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    ...NGROK_HEADERS
                },
                body: JSON.stringify({ username: trimmedUsername, password })
            });
            
            const data = await response.json();
            
            if (data.success) {
                localStorage.setItem('auth_token', data.token);
                localStorage.setItem('auth_user', JSON.stringify(data.user));
                
                setUser(data.user);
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
        clearSession();
        fetch(getApiUrl('/api/auth/logout'), { method: 'POST', headers: NGROK_HEADERS }).catch(() => {});
    };

    // Global 401 interceptor — auto-logout on expired token from any API call
    useEffect(() => {
        const originalFetch = window.fetch;
        window.fetch = async (...args) => {
            const response = await originalFetch(...args);
            if (response.status === 401) {
                const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
                if (!url.includes('/api/auth/login')) {
                    clearSession();
                }
            }
            return response;
        };
        return () => { window.fetch = originalFetch; };
    }, [clearSession]);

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
