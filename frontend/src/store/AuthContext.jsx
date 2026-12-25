import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, setStoredTokens, clearStoredTokens, getStoredAccessToken } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [permissions, setPermissions] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadMe = useCallback(async () => {
    try {
      const token = getStoredAccessToken();
      if (!token) {
        setUser(null);
        setPermissions(null);
        setLoading(false);
        return;
      }
      const res = await api.get('/users/me');
      setUser(res.data.data.user);
      setPermissions(res.data.data.permissions);
    } catch {
      clearStoredTokens();
      setUser(null);
      setPermissions(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMe();
  }, [loadMe]);

  const login = async (identifier, password) => {
    const res = await api.post('/auth/login', { identifier, password });
    setStoredTokens(res.data.data);
    setUser(res.data.data.user);
    setPermissions(res.data.data.permissions);
    return res.data.data;
  };

  const register = async ({ name, username, email, password }) => {
    const res = await api.post('/auth/register', { name, username, email, password });
    setStoredTokens(res.data.data);
    setUser(res.data.data.user);
    setPermissions(res.data.data.permissions);
    return res.data.data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // ignore network error on logout
    }
    clearStoredTokens();
    setUser(null);
    setPermissions(null);
  };

  return (
    <AuthContext.Provider value={{ user, permissions, loading, login, register, logout, refreshUser: loadMe }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
