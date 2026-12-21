'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { getSocketClient, disconnectSocketClient } from '@/socket/client';
import { useAuth } from './AuthContext';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!user?._id) {
      disconnectSocketClient();
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    let cancelled = false;
    let activeSocket = null;
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);

    async function initRealtime() {
      const explicitSocketUrl = process.env.NEXT_PUBLIC_SOCKET_URL;
      if (!explicitSocketUrl) {
        try {
          const res = await fetch('/api/health', { cache: 'no-store' });
          const health = await res.json().catch(() => null);
          if (cancelled) return;
          // On Vercel / serverless Next.js without custom server.js, skip Socket.IO polling spam
          // and let CallProvider + useChat operate cleanly via MongoDB REST signaling.
          if (health && health.socketAvailable === false) {
            disconnectSocketClient();
            setSocket(null);
            setConnected(false);
            return;
          }
        } catch {
          // Fall through to socket attempt if health probe fails locally
        }
      }

      if (cancelled) return;
      const s = getSocketClient();
      if (!s) return;
      activeSocket = s;
      s.on('connect', onConnect);
      s.on('disconnect', onDisconnect);
      s.connect();
      setSocket(s);
    }

    initRealtime();

    return () => {
      cancelled = true;
      if (activeSocket) {
        activeSocket.off('connect', onConnect);
        activeSocket.off('disconnect', onDisconnect);
      }
    };
  }, [user?._id]);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}
