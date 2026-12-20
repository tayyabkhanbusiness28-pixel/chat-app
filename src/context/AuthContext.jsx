'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { disconnectSocketClient } from '@/socket/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const userRef = useRef(null);
  userRef.current = user;

  const refreshMe = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        setUser(null);
        setUnreadNotifications(0);
        return null;
      }
      const data = await res.json();
      setUser(data.user || null);
      setUnreadNotifications(data.unreadNotifications || 0);
      return data.user || null;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  // Recover gracefully if an existing browser session expires or becomes invalid after redeploy
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.fetch !== 'function') return undefined;
    const origFetch = window.fetch.bind(window);
    let handling401 = false;

    window.fetch = async (input, init) => {
      const response = await origFetch(input, init);
      try {
        const url = typeof input === 'string' ? input : input?.url || '';
        const isApiCall = url.startsWith('/api/') || url.includes('/api/');
        const isAuthRoute = url.includes('/api/auth/');
        if (
          response.status === 401 &&
          isApiCall &&
          !isAuthRoute &&
          userRef.current &&
          !handling401
        ) {
          handling401 = true;
          disconnectSocketClient();
          setUser(null);
          setUnreadNotifications(0);
          toast.error('Session expired. Please sign in again.');
          setTimeout(() => {
            handling401 = false;
          }, 2000);
        }
      } catch {
        // Ignore interceptor errors
      }
      return response;
    };

    return () => {
      window.fetch = origFetch;
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      disconnectSocketClient();
      setUser(null);
      setUnreadNotifications(0);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        loading,
        unreadNotifications,
        setUnreadNotifications,
        refreshMe,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
