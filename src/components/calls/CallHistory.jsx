'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { format, isToday, isYesterday } from 'date-fns';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Phone,
  PhoneMissed,
  RefreshCw,
  Search,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Tabs } from '@/components/ui/tabs';
import { formatCallTimer } from './CallTimer';

const FILTER_TABS = [
  { value: 'all', label: 'All' },
  { value: 'audio', label: 'Audio' },
  { value: 'video', label: 'Video' },
  { value: 'missed', label: 'Missed' },
];

const PAGE_SIZE = 8;

function getDateGroupLabel(isoValue) {
  if (!isoValue) return 'Earlier';
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return 'Earlier';
  if (isToday(parsed)) return 'Today';
  if (isYesterday(parsed)) return 'Yesterday';
  return format(parsed, 'MMMM d, yyyy');
}

function formatCallDateTime(isoValue) {
  if (!isoValue) return '—';
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return '—';
  return format(parsed, 'MMM d, yyyy · h:mm a');
}

function getStatusPresentation(call) {
  if (call.missedCall || call.callStatus === 'missed') {
    return { label: 'Missed', variant: 'err', isMissed: true };
  }
  if (call.callStatus === 'busy') {
    return { label: 'Busy', variant: 'err', isMissed: true };
  }
  if (call.callStatus === 'rejected') {
    return { label: 'Declined', variant: 'warn', isMissed: true };
  }
  if (call.callStatus === 'connected' || call.callStatus === 'ringing' || call.callStatus === 'initiated') {
    return { label: 'Active', variant: 'ok', isMissed: false };
  }
  return { label: 'Completed', variant: 'ok', isMissed: false };
}

export default function CallHistory({ onCallback }) {
  const { user } = useAuth();
  const { socket } = useSocket();

  const [calls, setCalls] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_SIZE,
    total: 0,
    totalPages: 1,
    hasPrev: false,
    hasNext: false,
  });
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [callingKey, setCallingKey] = useState(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  const loadCalls = useCallback(
    async ({ silent = false } = {}) => {
      if (!user?._id) return;
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_SIZE),
        });
        if (filter === 'audio' || filter === 'video') params.set('type', filter);
        if (filter === 'missed') params.set('missed', 'true');
        if (debouncedSearch) params.set('q', debouncedSearch);

        const res = await fetch(`/api/call-history?${params.toString()}`, {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data.error || 'Could not fetch call history.');
          return;
        }
        setCalls(data.calls || []);
        if (data.pagination) {
          setPagination(data.pagination);
        }
      } catch {
        setError('Network error while loading call history.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?._id, filter, debouncedSearch, page]
  );

  useEffect(() => {
    loadCalls();
  }, [loadCalls]);

  // Live updates for completed/missed calls & contact online presence
  useEffect(() => {
    if (!socket) return undefined;

    const refreshQuietly = () => {
      loadCalls({ silent: true });
    };

    const handlePresence = ({ userId, isOnline, lastSeen }) => {
      if (!userId) return;
      setCalls((prev) =>
        prev.map((item) => {
          const updateUser = (u) =>
            u && String(u._id) === String(userId)
              ? { ...u, isOnline: Boolean(isOnline), lastSeen: lastSeen || u.lastSeen }
              : u;
          return {
            ...item,
            callerId: updateUser(item.callerId),
            receiverId: updateUser(item.receiverId),
          };
        })
      );
    };

    socket.on('call:end', refreshQuietly);
    socket.on('call:missed', refreshQuietly);
    socket.on('call:reject', refreshQuietly);
    socket.on('call:busy', refreshQuietly);
    socket.on('user:presence', handlePresence);

    return () => {
      socket.off('call:end', refreshQuietly);
      socket.off('call:missed', refreshQuietly);
      socket.off('call:reject', refreshQuietly);
      socket.off('call:busy', refreshQuietly);
      socket.off('user:presence', handlePresence);
    };
  }, [socket, loadCalls]);

  async function handleDelete(recordId) {
    if (!recordId || deletingId) return;
    setDeletingId(recordId);
    try {
      const res = await fetch(`/api/call-history/${recordId}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to delete call record.');
        return;
      }
      toast.success('Call record deleted.');
      await loadCalls({ silent: true });
    } catch {
      toast.error('Network error while deleting call record.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleClearAll() {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 4000);
      return;
    }
    setClearing(true);
    try {
      const res = await fetch('/api/call-history', {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || 'Failed to clear call history.');
        return;
      }
      toast.success('Call history cleared.');
      setConfirmClear(false);
      await loadCalls({ silent: true });
    } catch {
      toast.error('Network error while clearing call history.');
    } finally {
      setClearing(false);
    }
  }

  const groupedCalls = useMemo(() => {
    const groups = [];
    const byLabel = new Map();
    for (const item of calls) {
      const label = getDateGroupLabel(item.startedAt || item.createdAt);
      if (!byLabel.has(label)) {
        const entry = { label, items: [] };
        byLabel.set(label, entry);
        groups.push(entry);
      }
      byLabel.get(label).items.push(item);
    }
    return groups;
  }, [calls]);

  async function handleTriggerCallback(convObj, mode, key) {
    if (!onCallback || !convObj?._id) return;
    setCallingKey(key);
    try {
      await onCallback(convObj, mode);
    } finally {
      setCallingKey(null);
    }
  }

  function handleResetFilters() {
    setFilter('all');
    setSearch('');
    setDebouncedSearch('');
    setPage(1);
  }

  const startItem = pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const endItem = Math.min(pagination.total, pagination.page * pagination.limit);

  return (
    <div className="space-y-4">
      {/* Toolbar: Filter Tabs, Username Search & Refresh */}
      <Card className="p-3 sm:p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <Tabs
            tabs={FILTER_TABS}
            value={filter}
            onChange={(val) => {
              setFilter(val);
              setPage(1);
            }}
            className="md:max-w-sm"
          />

          <div className="flex flex-1 items-center gap-2 md:justify-end">
            <div className="relative w-full md:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by username or name..."
                aria-label="Search call history by username"
                className="pl-9 pr-8 bg-surface-0/70"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setDebouncedSearch('');
                    setPage(1);
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-ink-muted hover:bg-surface-2 hover:text-ink-primary cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={() => loadCalls({ silent: true })}
              disabled={loading || refreshing}
              className="shrink-0"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>

            {pagination.total > 0 && (
              <Button
                variant={confirmClear ? 'danger' : 'ghost'}
                size="sm"
                onClick={handleClearAll}
                disabled={loading || clearing}
                className="shrink-0"
              >
                {clearing ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                <span>{confirmClear ? 'Confirm Clear?' : 'Clear'}</span>
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Loading Skeletons */}
      {loading ? (
        <div className="space-y-3" aria-label="Loading call history">
          {[1, 2, 3, 4].map((n) => (
            <Card key={n} className="p-4">
              <div className="flex items-center justify-between gap-4 animate-pulse">
                <div className="flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-full bg-surface-2" />
                  <div className="space-y-2">
                    <div className="h-4 w-36 rounded-md bg-surface-2" />
                    <div className="h-3 w-48 rounded-md bg-surface-2" />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="h-9 w-24 rounded-xl bg-surface-2" />
                  <div className="h-9 w-9 rounded-xl bg-surface-2" />
                </div>
              </div>
            </Card>
          ))}
        </div>
      ) : error ? (
        /* Error State */
        <Card className="border-status-err/30 bg-status-err/5 p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-status-err/15 text-status-err">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h3 className="text-sm font-semibold text-ink-primary">Unable to load call history</h3>
          <p className="mt-1 text-xs text-ink-muted">{error}</p>
          <Button variant="secondary" size="sm" onClick={() => loadCalls()} className="mt-4">
            <RefreshCw className="h-3.5 w-3.5" /> Try Again
          </Button>
        </Card>
      ) : calls.length === 0 ? (
        /* Empty State */
        <Card className="p-10 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-primary/10 text-accent-primary">
            {filter === 'missed' ? (
              <PhoneMissed className="h-7 w-7 text-status-err" />
            ) : filter === 'video' ? (
              <Video className="h-7 w-7" />
            ) : (
              <Phone className="h-7 w-7" />
            )}
          </div>
          <h3 className="text-base font-semibold text-ink-primary">No call records found</h3>
          <p className="mx-auto mt-1 max-w-sm text-xs text-ink-muted">
            {debouncedSearch || filter !== 'all'
              ? 'No calls matched your current filter or username search.'
              : 'Your incoming, outgoing, and missed audio/video calls will appear here.'}
          </p>
          {(debouncedSearch || filter !== 'all') && (
            <Button variant="secondary" size="sm" onClick={handleResetFilters} className="mt-4">
              Clear Filters
            </Button>
          )}
        </Card>
      ) : (
        /* Call History Cards Grouped by Date */
        <div className="space-y-5">
          {groupedCalls.map((group) => (
            <div key={group.label} className="space-y-2.5">
              <div className="flex items-center gap-2 px-1">
                <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  {group.label}
                </span>
                <div className="h-px flex-1 bg-border-subtle" />
              </div>

              <div className="space-y-3">
                {group.items.map((c) => {
                  const isOutgoing = String(c.callerId?._id || c.callerId) === String(user?._id);
                  const other = isOutgoing ? c.receiverId : c.callerId;
                  const convObj = c.conversationId;
                  const isGroup = Boolean(c.isGroupCall || convObj?.isGroup);
                  const displayName = isGroup
                    ? convObj?.group?.name || 'Group Call'
                    : other?.name || 'Unknown User';
                  const usernameLabel = !isGroup && other?.username ? `@${other.username}` : '';
                  const avatarSrc = isGroup ? convObj?.group?.avatar : other?.avatar;
                  const isOnline = !isGroup && Boolean(other?.isOnline);
                  const statusMeta = getStatusPresentation(c);
                  const isVideo = c.callType === 'video';
                  const convId = convObj?._id || convObj;

                  return (
                    <Card
                      key={c._id}
                      className="group p-4 transition-all duration-200 hover:border-accent-primary/40 hover:shadow-md"
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        {/* Left: Avatar, Contact Name, Status & Timestamp */}
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div className="relative">
                            <Avatar
                              src={avatarSrc}
                              name={displayName}
                              online={isOnline}
                              showStatus={!isGroup}
                              size="lg"
                            />
                            <span
                              className={`absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border border-surface-1 shadow-xs ${
                                statusMeta.isMissed
                                  ? 'bg-status-err text-white'
                                  : isVideo
                                  ? 'bg-accent-primary text-white'
                                  : 'bg-status-ok text-white'
                              }`}
                              title={isVideo ? 'Video Call' : 'Audio Call'}
                            >
                              {statusMeta.isMissed ? (
                                <PhoneMissed className="h-2.5 w-2.5" />
                              ) : isVideo ? (
                                <Video className="h-2.5 w-2.5" />
                              ) : (
                                <Phone className="h-2.5 w-2.5" />
                              )}
                            </span>
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="truncate text-sm font-semibold text-ink-primary">
                                {displayName}
                              </p>
                              {usernameLabel && (
                                <span className="truncate text-xs text-ink-muted">
                                  {usernameLabel}
                                </span>
                              )}
                              {isGroup && (
                                <Badge variant="default" className="gap-1">
                                  <Users className="h-2.5 w-2.5" /> Group
                                </Badge>
                              )}
                              <Badge variant={statusMeta.variant} className="gap-1">
                                {statusMeta.isMissed && <PhoneMissed className="h-2.5 w-2.5" />}
                                {statusMeta.label}
                              </Badge>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                              <span className="inline-flex items-center gap-1">
                                {isOutgoing ? (
                                  <ArrowUpRight className="h-3.5 w-3.5 text-status-ok" />
                                ) : statusMeta.isMissed ? (
                                  <ArrowDownLeft className="h-3.5 w-3.5 text-status-err" />
                                ) : (
                                  <ArrowDownLeft className="h-3.5 w-3.5 text-accent-primary" />
                                )}
                                {isOutgoing ? 'Outgoing' : 'Incoming'}
                              </span>

                              <span className="inline-flex items-center gap-1 font-medium">
                                {isVideo ? (
                                  <>
                                    <Video className="h-3.5 w-3.5 text-accent-primary" />
                                    <span className="text-accent-primary">Video</span>
                                  </>
                                ) : (
                                  <>
                                    <Phone className="h-3.5 w-3.5 text-status-ok" />
                                    <span className="text-status-ok">Audio</span>
                                  </>
                                )}
                              </span>

                              <span>{formatCallDateTime(c.startedAt || c.createdAt)}</span>

                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {c.duration > 0 ? formatCallTimer(c.duration) : '00:00'}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right: Call Back Actions & Delete */}
                        <div className="flex items-center justify-end gap-2 shrink-0 pt-1 sm:pt-0">
                          {onCallback && convId && (
                            <>
                              <Button
                                size="sm"
                                variant={isVideo ? 'default' : 'secondary'}
                                disabled={callingKey !== null}
                                onClick={() =>
                                  handleTriggerCallback(
                                    { _id: convId },
                                    c.callType,
                                    `${c._id}-primary`
                                  )
                                }
                                className={
                                  isVideo
                                    ? 'shadow-xs'
                                    : 'border-status-ok/30 bg-status-ok/10 text-status-ok hover:bg-status-ok/20'
                                }
                              >
                                {callingKey === `${c._id}-primary` ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : isVideo ? (
                                  <Video className="h-3.5 w-3.5" />
                                ) : (
                                  <Phone className="h-3.5 w-3.5" />
                                )}
                                Call Back
                              </Button>

                              <Button
                                size="icon"
                                variant="ghost"
                                disabled={callingKey !== null}
                                onClick={() =>
                                  handleTriggerCallback(
                                    { _id: convId },
                                    isVideo ? 'audio' : 'video',
                                    `${c._id}-alt`
                                  )
                                }
                                title={isVideo ? 'Audio call back' : 'Video call back'}
                                aria-label={isVideo ? 'Audio call back' : 'Video call back'}
                                className={
                                  isVideo
                                    ? 'text-status-ok hover:bg-status-ok/10'
                                    : 'text-accent-primary hover:bg-accent-primary/10'
                                }
                              >
                                {callingKey === `${c._id}-alt` ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : isVideo ? (
                                  <Phone className="h-4 w-4" />
                                ) : (
                                  <Video className="h-4 w-4" />
                                )}
                              </Button>
                            </>
                          )}

                          <Button
                            size="icon"
                            variant="ghost"
                            disabled={deletingId === c._id}
                            onClick={() => handleDelete(c._id)}
                            title="Delete call record"
                            aria-label="Delete call record"
                            className="text-ink-muted hover:bg-status-err/10 hover:text-status-err"
                          >
                            {deletingId === c._id ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Trash2 className="h-4 w-4" />
                            )}
                          </Button>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pagination Footer */}
      {!loading && !error && pagination.total > 0 && (
        <Card className="p-3 sm:p-4">
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
            <p className="text-xs text-ink-muted">
              Showing <span className="font-semibold text-ink-primary">{startItem}</span>–
              <span className="font-semibold text-ink-primary">{endItem}</span> of{' '}
              <span className="font-semibold text-ink-primary">{pagination.total}</span> calls
            </p>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={!pagination.hasPrev}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" /> Previous
              </Button>
              <span className="px-2 text-xs font-medium text-ink-secondary">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={!pagination.hasNext}
                onClick={() => setPage((p) => p + 1)}
              >
                Next <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
