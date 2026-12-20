'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { format } from 'date-fns';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Phone,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOutgoing,
  RefreshCw,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { useCall } from './CallProvider';
import { cn, formatDuration } from '@/lib/utils';

const PAGE_LIMIT = 10;

const FILTER_TABS = [
  { value: 'all', label: 'All' },
  { value: 'audio', label: 'Audio' },
  { value: 'video', label: 'Video' },
  { value: 'missed', label: 'Missed' },
];

function CallSkeletonList() {
  return (
    <div className="space-y-3" aria-label="Loading call history">
      {Array.from({ length: 5 }).map((_, idx) => (
        <div
          key={idx}
          className="flex animate-pulse items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-1 p-4 shadow-xs"
        >
          <div className="flex items-center gap-3.5">
            <div className="h-11 w-11 shrink-0 rounded-full bg-surface-2" />
            <div className="space-y-2">
              <div className="h-4 w-36 rounded-md bg-surface-2" />
              <div className="h-3 w-48 rounded-md bg-surface-2" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-xl bg-surface-2" />
            <div className="h-8 w-8 rounded-xl bg-surface-2" />
            <div className="h-8 w-8 rounded-xl bg-surface-2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function CallHistory() {
  const { user } = useAuth();
  const { socket } = useSocket();
  const { startCall, startGroupCall, callState } = useCall();

  const [calls, setCalls] = useState([]);
  const [filter, setFilter] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
    hasNext: false,
    hasPrev: false,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState(null);

  const abortRef = useRef(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      setDebouncedQuery(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchCalls = useCallback(
    async ({ silent = false } = {}) => {
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (!silent) setLoading(true);
      else setRefreshing(true);
      setError('');

      try {
        const params = new URLSearchParams();
        params.set('page', String(page));
        params.set('limit', String(PAGE_LIMIT));
        if (filter === 'audio' || filter === 'video') params.set('type', filter);
        if (filter === 'missed') params.set('missed', 'true');
        if (debouncedQuery) params.set('q', debouncedQuery);

        const res = await fetch(`/api/calls?${params.toString()}`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || 'Could not load call history');
        }

        setCalls(data.calls || []);
        if (data.pagination) {
          setPagination(data.pagination);
        }
      } catch (err) {
        if (err.name === 'AbortError') return;
        const msg = err.message || 'Could not load call history';
        setError(msg);
        if (!silent) toast.error(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filter, debouncedQuery, page]
  );

  useEffect(() => {
    fetchCalls();
    return () => {
      if (abortRef.current) abortRef.current.abort();
    };
  }, [fetchCalls]);

  // Real-time presence & call history updates over Socket.IO
  useEffect(() => {
    if (!socket) return;

    const handlePresence = ({ userId, isOnline, lastSeen }) => {
      if (!userId) return;
      const uid = String(userId);
      setCalls((prev) =>
        prev.map((c) => {
          let changed = false;
          const next = { ...c };
          if (c.callerId && String(c.callerId._id) === uid) {
            next.callerId = { ...c.callerId, isOnline: Boolean(isOnline), lastSeen };
            changed = true;
          }
          if (c.receiverId && String(c.receiverId._id) === uid) {
            next.receiverId = { ...c.receiverId, isOnline: Boolean(isOnline), lastSeen };
            changed = true;
          }
          return changed ? next : c;
        })
      );
    };

    const handleCallRefresh = () => {
      fetchCalls({ silent: true });
    };

    socket.on('user:presence', handlePresence);
    socket.on('call:invite', handleCallRefresh);
    socket.on('call:accept', handleCallRefresh);
    socket.on('call:reject', handleCallRefresh);
    socket.on('call:missed', handleCallRefresh);
    socket.on('call:end', handleCallRefresh);

    return () => {
      socket.off('user:presence', handlePresence);
      socket.off('call:invite', handleCallRefresh);
      socket.off('call:accept', handleCallRefresh);
      socket.off('call:reject', handleCallRefresh);
      socket.off('call:missed', handleCallRefresh);
      socket.off('call:end', handleCallRefresh);
    };
  }, [socket, fetchCalls]);

  const handleFilterChange = (nextFilter) => {
    setPage(1);
    setFilter(nextFilter);
  };

  const handleCallback = async (call, requestedType) => {
    const convId = call.conversationId?._id || call.conversationId;
    if (!convId) {
      toast.error('Conversation unavailable for callback.');
      return;
    }

    if (call.isGroupCall || call.conversationId?.isGroup) {
      await startGroupCall(
        {
          _id: convId,
          isGroup: true,
          group: call.conversationId?.group || { name: 'Group Call' },
        },
        requestedType
      );
      return;
    }

    const participants = [call.callerId, call.receiverId].filter(Boolean);
    await startCall({ _id: convId, isGroup: false, participants }, requestedType);
  };

  const handleDelete = async (callId) => {
    if (!callId || deletingId) return;
    setDeletingId(callId);
    try {
      const res = await fetch(`/api/calls/${callId}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to delete call record.');
      }

      toast.success('Call record removed');
      if (calls.length === 1 && page > 1) {
        setPage((p) => Math.max(1, p - 1));
      } else {
        await fetchCalls({ silent: true });
      }
    } catch (err) {
      toast.error(err.message || 'Could not delete call record.');
    } finally {
      setDeletingId(null);
    }
  };

  const isBusyInCall = callState?.status && callState.status !== 'idle';

  return (
    <div className="space-y-4">
      {/* Toolbar: Filter Tabs, Search, Refresh */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border-subtle bg-surface-1 p-3.5 shadow-xs sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Tabs
            tabs={FILTER_TABS}
            value={filter}
            onChange={handleFilterChange}
            className="w-full sm:w-80"
          />

          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="px-3 py-1 text-xs">
              {pagination.total} {pagination.total === 1 ? 'record' : 'records'}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => fetchCalls({ silent: true })}
              disabled={loading || refreshing}
              className="gap-1.5"
            >
              <RefreshCw className={cn('h-3.5 w-3.5', (loading || refreshing) && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Search by username or name */}
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <Input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search calls by name, @username, or group..."
            aria-label="Search call history by username"
            className="pl-9 pr-9"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                setDebouncedQuery('');
                setPage(1);
              }}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-ink-muted hover:bg-surface-2 hover:text-ink-primary cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-status-err/30 bg-status-err/10 p-4 text-sm text-status-err sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchCalls()}
            className="border-status-err/40 text-status-err hover:bg-status-err/15"
          >
            Try Again
          </Button>
        </div>
      )}

      {/* Content List */}
      {loading ? (
        <CallSkeletonList />
      ) : calls.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-border-subtle bg-surface-1 px-6 py-14 text-center shadow-xs">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-primary/10 text-accent-primary">
            <PhoneCall className="h-6 w-6" />
          </div>
          <p className="text-base font-semibold text-ink-primary">
            {debouncedQuery || filter !== 'all' ? 'No matching calls found' : 'No call history yet'}
          </p>
          <p className="mt-1 max-w-sm text-xs text-ink-muted">
            {debouncedQuery || filter !== 'all'
              ? 'Try clearing your search term or switching the active filter tab.'
              : 'Your incoming, outgoing, and missed audio & video calls will appear here.'}
          </p>
          {(debouncedQuery || filter !== 'all') && (
            <Button
              variant="secondary"
              size="sm"
              className="mt-4"
              onClick={() => {
                setFilter('all');
                setSearchInput('');
                setDebouncedQuery('');
                setPage(1);
              }}
            >
              Reset Filters
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {calls.map((call) => {
            const isOutgoing = String(call.callerId?._id) === String(user?._id);
            const peer = isOutgoing ? call.receiverId : call.callerId;
            const isGroup = Boolean(call.isGroupCall || call.conversationId?.isGroup);
            const title = isGroup
              ? call.conversationId?.group?.name || 'Group Call'
              : peer?.name || peer?.username || 'Unknown User';
            const subtitleHandle = !isGroup && peer?.username ? `@${peer.username}` : null;
            const avatar = isGroup ? call.conversationId?.group?.avatar : peer?.avatar;
            const isMissed =
              Boolean(call.missedCall) ||
              call.callStatus === 'missed' ||
              call.callStatus === 'rejected';
            const isVideo = call.callType === 'video';
            const timestamp = call.startedAt || call.createdAt;
            const hasConversation = Boolean(call.conversationId?._id || call.conversationId);

            return (
              <div
                key={call._id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-1 p-4 shadow-xs transition-all hover:border-accent-primary/35 hover:shadow-sm sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 items-center gap-3.5">
                  <div className="relative shrink-0">
                    <Avatar
                      src={avatar}
                      name={title}
                      size="md"
                      online={Boolean(peer?.isOnline)}
                      showStatus={!isGroup}
                    />
                    <span
                      title={isMissed ? 'Missed call' : isVideo ? 'Video call' : 'Audio call'}
                      className={cn(
                        'absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-surface-1 shadow-xs',
                        isMissed
                          ? 'bg-status-err text-white'
                          : isVideo
                            ? 'bg-accent-primary text-white'
                            : 'bg-status-ok text-white'
                      )}
                    >
                      {isMissed ? (
                        <PhoneMissed className="h-2.5 w-2.5" />
                      ) : isVideo ? (
                        <Video className="h-2.5 w-2.5" />
                      ) : (
                        <Phone className="h-2.5 w-2.5" />
                      )}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-ink-primary">{title}</p>
                      {subtitleHandle && (
                        <span className="truncate text-xs text-ink-muted">{subtitleHandle}</span>
                      )}
                      {isGroup && (
                        <Badge variant="default" className="gap-1">
                          <Users className="h-2.5 w-2.5" />
                          Group
                        </Badge>
                      )}
                      {isMissed ? (
                        <Badge variant="err">
                          {call.callStatus === 'rejected' ? 'Declined' : 'Missed'}
                        </Badge>
                      ) : (
                        <Badge
                          variant={isVideo ? 'default' : 'ok'}
                          className="capitalize"
                        >
                          {call.callType}
                        </Badge>
                      )}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 font-medium',
                          isMissed
                            ? 'text-status-err'
                            : isVideo
                              ? 'text-accent-primary'
                              : 'text-status-ok'
                        )}
                      >
                        {isMissed ? (
                          <PhoneMissed className="h-3.5 w-3.5" />
                        ) : isOutgoing ? (
                          <PhoneOutgoing className="h-3.5 w-3.5" />
                        ) : (
                          <PhoneIncoming className="h-3.5 w-3.5" />
                        )}
                        {isMissed
                          ? call.callStatus === 'rejected'
                            ? isOutgoing
                              ? 'Declined'
                              : 'Declined by you'
                            : isOutgoing
                              ? 'Unanswered'
                              : 'Missed call'
                          : isOutgoing
                            ? 'Outgoing'
                            : 'Incoming'}
                      </span>

                      {timestamp && (
                        <span>{format(new Date(timestamp), 'MMM d, yyyy · p')}</span>
                      )}

                      {call.duration > 0 && (
                        <span className="inline-flex items-center gap-1 font-medium text-ink-primary">
                          <Clock className="h-3 w-3 text-ink-muted" />
                          {formatDuration(call.duration)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Call Back & Delete Controls */}
                <div className="flex items-center justify-end gap-2 border-t border-border-subtle pt-2.5 sm:border-t-0 sm:pt-0">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCallback(call, 'audio')}
                    disabled={!hasConversation || isBusyInCall}
                    title="Audio call back"
                    className="gap-1.5 border-status-ok/30 text-status-ok hover:bg-status-ok/10 hover:text-status-ok"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span className="text-xs">Audio</span>
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleCallback(call, 'video')}
                    disabled={!hasConversation || isBusyInCall}
                    title="Video call back"
                    className="gap-1.5 border-accent-primary/30 text-accent-primary hover:bg-accent-primary/10 hover:text-accent-primary"
                  >
                    <Video className="h-3.5 w-3.5" />
                    <span className="text-xs">Video</span>
                  </Button>

                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => handleDelete(call._id)}
                    disabled={deletingId === call._id}
                    title="Delete call record"
                    aria-label="Delete call record"
                    className="h-8 w-8 text-ink-muted hover:bg-status-err/10 hover:text-status-err"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-border-subtle bg-surface-1 px-4 py-3 shadow-xs">
          <p className="text-xs text-ink-muted">
            Page <span className="font-semibold text-ink-primary">{pagination.page}</span> of{' '}
            <span className="font-semibold text-ink-primary">{pagination.totalPages}</span>
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!pagination.hasPrev || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="gap-1"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={!pagination.hasNext || loading}
              onClick={() => setPage((p) => p + 1)}
              className="gap-1"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
