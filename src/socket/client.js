'use client';

import { io } from 'socket.io-client';

let socketInstance = null;

export function getSocketClient() {
  if (typeof window === 'undefined') return null;
  if (!socketInstance) {
    const targetUrl = process.env.NEXT_PUBLIC_SOCKET_URL || undefined;
    socketInstance = io(targetUrl, {
      path: '/socket.io',
      withCredentials: true,
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: 4,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000,
    });
  }
  return socketInstance;
}

export function disconnectSocketClient() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
