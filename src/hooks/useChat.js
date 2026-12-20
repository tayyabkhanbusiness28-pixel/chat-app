'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';

export function useChat() {
  const { user, setUnreadNotifications } = useAuth();
  const { socket, connected } = useSocket();

  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [typingByConv, setTypingByConv] = useState({});
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);

  const activeConvIdRef = useRef(activeConvId);
  activeConvIdRef.current = activeConvId;

  const fetchConversations = useCallback(async () => {
    if (!user?._id) return;
    try {
      const res = await fetch('/api/conversations', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setConversations(data.conversations || []);
    } catch {
      // Ignore transient network error
    } finally {
      setLoadingConvs(false);
    }
  }, [user?._id]);

  const fetchMessages = useCallback(async (convId, searchQuery = '') => {
    if (!convId) {
      setMessages([]);
      return;
    }
    setLoadingMsgs(true);
    try {
      const url = `/api/messages?conversationId=${encodeURIComponent(convId)}${
        searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ''
      }`;
      const res = await fetch(url, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      setMessages(data.messages || []);
    } finally {
      setLoadingMsgs(false);
    }
  }, []);

  const markAsRead = useCallback(
    async (convId) => {
      if (!convId || !user?._id) return;
      setConversations((prev) =>
        prev.map((c) => (c._id === convId ? { ...c, unreadCount: 0 } : c))
      );
      if (socket && connected) {
        socket.emit('message:read', { conversationId: convId });
      } else {
        await fetch('/api/messages/read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ conversationId: convId }),
        });
      }
    },
    [socket, connected, user?._id]
  );

  const selectConversation = useCallback(
    async (convId) => {
      setActiveConvId(convId);
      if (socket && connected && convId) {
        socket.emit('conversation:join', { conversationId: convId });
      }
      await fetchMessages(convId);
      await markAsRead(convId);
    },
    [fetchMessages, markAsRead, socket, connected]
  );

  useEffect(() => {
    if (user?._id) fetchConversations();
  }, [user?._id, fetchConversations]);

  // Real-time Socket.IO event listeners
  useEffect(() => {
    if (!socket || !user?._id) return;

    const handleNewMessage = ({ conversationId, message }) => {
      if (!message) return;

      const isCurrent = activeConvIdRef.current === conversationId;
      const isFromOther = String(message.sender?._id || message.sender) !== user._id;

      if (isCurrent) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === message._id)) return prev;
          return [...prev, message];
        });
        if (isFromOther) {
          socket.emit('message:read', { conversationId });
        }
      } else if (isFromOther) {
        socket.emit('message:delivered', { conversationId, messageId: message._id });
        setUnreadNotifications((n) => n + 1);
      }

      setConversations((prev) => {
        const exists = prev.some((c) => c._id === conversationId);
        if (!exists) {
          fetchConversations();
          return prev;
        }
        return prev
          .map((c) => {
            if (c._id !== conversationId) return c;
            if (isFromOther && !isCurrent && !c.isMuted) {
              toast.info(`${message.sender?.name || 'New message'}`, {
                description: message.content || `[${message.type}]`,
              });
            }
            return {
              ...c,
              lastMessage: message,
              lastMessageAt: message.createdAt,
              unreadCount: isCurrent || !isFromOther ? 0 : (c.unreadCount || 0) + 1,
            };
          })
          .sort((a, b) => {
            if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
            return new Date(b.lastMessageAt) - new Date(a.lastMessageAt);
          });
      });
    };

    const handleUpdatedMessage = ({ conversationId, message }) => {
      if (activeConvIdRef.current === conversationId && message) {
        setMessages((prev) => prev.map((m) => (m._id === message._id ? message : m)));
      }
      fetchConversations();
    };

    const handleTyping = ({ conversationId, userId, userName, isTyping }) => {
      if (userId === user._id) return;
      setTypingByConv((prev) => {
        const current = { ...(prev[conversationId] || {}) };
        if (isTyping) current[userId] = userName;
        else delete current[userId];
        return { ...prev, [conversationId]: current };
      });
    };

    const handlePresence = ({ userId, isOnline, lastSeen }) => {
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          participants: (c.participants || []).map((p) =>
            String(p._id) === String(userId) ? { ...p, isOnline, lastSeen } : p
          ),
        }))
      );
    };

    const handleRead = ({ conversationId, userId }) => {
      if (activeConvIdRef.current === conversationId) {
        setMessages((prev) =>
          prev.map((m) => {
            const readBy = m.readBy || [];
            if (readBy.some((id) => String(id) === String(userId))) return m;
            return { ...m, readBy: [...readBy, userId], deliveredTo: [...(m.deliveredTo || []), userId] };
          })
        );
      }
    };

    const handleDelivered = ({ conversationId, userId }) => {
      if (activeConvIdRef.current === conversationId) {
        setMessages((prev) =>
          prev.map((m) => {
            const del = m.deliveredTo || [];
            if (del.some((id) => String(id) === String(userId))) return m;
            return { ...m, deliveredTo: [...del, userId] };
          })
        );
      }
    };

    const handleConvSync = () => fetchConversations();
    const handleConvDeleted = ({ conversationId }) => {
      setConversations((prev) => prev.filter((c) => c._id !== conversationId));
      if (activeConvIdRef.current === conversationId) {
        setActiveConvId(null);
        setMessages([]);
      }
    };

    socket.on('message:new', handleNewMessage);
    socket.on('message:updated', handleUpdatedMessage);
    socket.on('typing:update', handleTyping);
    socket.on('user:presence', handlePresence);
    socket.on('message:read', handleRead);
    socket.on('message:delivered', handleDelivered);
    socket.on('conversation:new', handleConvSync);
    socket.on('conversation:updated', handleConvSync);
    socket.on('conversation:deleted', handleConvDeleted);
    socket.on('group:removed', handleConvDeleted);

    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('message:updated', handleUpdatedMessage);
      socket.off('typing:update', handleTyping);
      socket.off('user:presence', handlePresence);
      socket.off('message:read', handleRead);
      socket.off('message:delivered', handleDelivered);
      socket.off('conversation:new', handleConvSync);
      socket.off('conversation:updated', handleConvSync);
      socket.off('conversation:deleted', handleConvDeleted);
      socket.off('group:removed', handleConvDeleted);
    };
  }, [socket, user?._id, fetchConversations, setUnreadNotifications]);

  // Fallback polling when Socket.IO is temporarily disconnected
  useEffect(() => {
    if (connected || !user?._id) return;
    const id = setInterval(() => {
      fetchConversations();
      if (activeConvIdRef.current) fetchMessages(activeConvIdRef.current);
    }, 6000);
    return () => clearInterval(id);
  }, [connected, user?._id, fetchConversations, fetchMessages]);

  const sendMessage = useCallback(
    async ({ conversationId, type = 'text', content = '', attachments = [], replyTo = null }) => {
      if (!conversationId) return null;

      if (socket && connected) {
        return new Promise((resolve, reject) => {
          socket.emit(
            'message:send',
            { conversationId, type, content, attachments, replyTo },
            (ack) => {
              if (ack?.ok) resolve(ack.message);
              else reject(new Error(ack?.error || 'Failed to send'));
            }
          );
        });
      }

      // HTTP REST fallback if socket temporarily unavailable
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId, type, content, attachments, replyTo }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send message');
      setMessages((prev) => (prev.some((m) => m._id === data.message._id) ? prev : [...prev, data.message]));
      fetchConversations();
      return data.message;
    },
    [socket, connected, fetchConversations]
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c._id === activeConvId) || null,
    [conversations, activeConvId]
  );

  return {
    conversations,
    setConversations,
    activeConvId,
    activeConversation,
    messages,
    setMessages,
    typingByConv,
    loadingConvs,
    loadingMsgs,
    fetchConversations,
    fetchMessages,
    selectConversation,
    sendMessage,
    markAsRead,
  };
}
