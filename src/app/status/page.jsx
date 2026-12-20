'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { format } from 'date-fns';
import {
  ArrowLeft,
  CircleDot,
  Eye,
  Image as ImageIcon,
  Moon,
  Plus,
  RefreshCw,
  Sun,
  Trash2,
  Type,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { useTheme } from '@/context/ThemeContext';
import { useChatStore } from '@/store/useChatStore';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs } from '@/components/ui/tabs';

const StatusCreatorModal = dynamic(() => import('@/components/status/StatusCreatorModal'), {
  ssr: false,
});
const StatusViewerModal = dynamic(() => import('@/components/status/StatusViewerModal'), {
  ssr: false,
});

const STATUS_TABS = [
  { value: 'recent', label: 'Recent Updates' },
  { value: 'unseen', label: 'Unseen Updates' },
  { value: 'viewed', label: 'Viewed Updates' },
  { value: 'mine', label: 'My Status' },
];

export default function StatusPage() {
  const { user, loading: authLoading } = useAuth();
  const { socket } = useSocket();
  const { theme, toggleTheme } = useTheme();
  const setUnseenStatusCount = useChatStore((s) => s.setUnseenStatusCount);

  const [tab, setTab] = useState('recent');
  const [data, setData] = useState({
    myStatuses: [],
    recentUpdates: [],
    unseenUpdates: [],
    viewedUpdates: [],
    unseenTotal: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [viewerState, setViewerState] = useState({ open: false, groups: [], index: 0 });

  const loadStatuses = useCallback(
    async ({ silent = false } = {}) => {
      if (!user?._id) return;
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetch('/api/statuses', {
          cache: 'no-store',
          credentials: 'same-origin',
        });
        const json = await res.json().catch(() => ({}));
        if (res.ok && json.ok) {
          setData(json);
          setUnseenStatusCount(json.unseenTotal || 0);
        }
      } catch {
        toast.error('Failed to load statuses');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [user?._id, setUnseenStatusCount]
  );

  useEffect(() => {
    loadStatuses();
  }, [loadStatuses]);

  useEffect(() => {
    if (!socket) return undefined;
    const refresh = () => loadStatuses({ silent: true });
    socket.on('status:new', refresh);
    socket.on('status:viewed', refresh);
    socket.on('status:reacted', refresh);
    socket.on('status:deleted', refresh);
    return () => {
      socket.off('status:new', refresh);
      socket.off('status:viewed', refresh);
      socket.off('status:reacted', refresh);
      socket.off('status:deleted', refresh);
    };
  }, [socket, loadStatuses]);

  async function handleDeleteMyStatus(id) {
    try {
      const res = await fetch(`/api/statuses/${id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        toast.error('Failed to delete status');
        return;
      }
      toast.success('Status deleted');
      loadStatuses({ silent: true });
    } catch {
      toast.error('Network error deleting status');
    }
  }

  if (authLoading) {
    return (
      <div className="figma-grid flex min-h-screen items-center justify-center bg-surface-0 text-sm text-ink-muted">
        Loading ChatWave Status...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="figma-grid flex min-h-screen flex-col items-center justify-center gap-4 bg-surface-0 p-4">
        <p className="text-sm text-ink-muted">Please sign in to view ChatWave Status updates.</p>
        <Link href="/login">
          <Button>Go to Login</Button>
        </Link>
      </div>
    );
  }

  const activeGroups =
    tab === 'unseen'
      ? data.unseenUpdates
      : tab === 'viewed'
      ? data.viewedUpdates
      : data.recentUpdates;

  const myGroup =
    data.myStatuses.length > 0
      ? [{ owner: user, statuses: data.myStatuses }]
      : [];

  return (
    <div className="figma-grid min-h-screen bg-surface-0 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-border-subtle bg-surface-1 p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" /> Back to Chats
              </Button>
            </Link>

            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-primary/15 text-accent-primary">
                <CircleDot className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-ink-primary sm:text-2xl">
                  Status Updates
                </h1>
                <p className="text-xs text-ink-muted">
                  24-hour photo, video &amp; text stories with privacy controls
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setCreatorOpen(true)}>
              <Plus className="h-4 w-4" /> New Status
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={() => loadStatuses({ silent: true })}
              disabled={refreshing}
              title="Refresh statuses"
            >
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>
            <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        {/* My Status Quick Card */}
        <Card className="p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div
              className="flex items-center gap-3.5 cursor-pointer"
              onClick={() => {
                if (data.myStatuses.length > 0) {
                  setViewerState({ open: true, groups: myGroup, index: 0 });
                } else {
                  setCreatorOpen(true);
                }
              }}
            >
              <div
                className={`rounded-full p-0.5 ${
                  data.myStatuses.length > 0
                    ? 'ring-2 ring-accent-primary ring-offset-2 ring-offset-surface-1'
                    : ''
                }`}
              >
                <Avatar src={user.avatar} name={user.name} size="lg" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-ink-primary">My Status</p>
                  <Badge variant="default">{data.myStatuses.length} active</Badge>
                </div>
                <p className="text-xs text-ink-muted">
                  {data.myStatuses.length > 0
                    ? 'Click to view your story, viewers, and reactions'
                    : 'Tap to share a photo, video, or text update'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {data.myStatuses.length > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setViewerState({ open: true, groups: myGroup, index: 0 })}
                >
                  <Eye className="h-3.5 w-3.5" /> View My Story
                </Button>
              )}
              <Button size="sm" variant="secondary" onClick={() => setCreatorOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Add
              </Button>
            </div>
          </div>
        </Card>

        {/* Filter Tabs */}
        <Card className="p-3">
          <Tabs tabs={STATUS_TABS} value={tab} onChange={setTab} />
        </Card>

        {/* List Body */}
        {loading ? (
          <div className="grid gap-3 sm:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <Card key={n} className="p-4 animate-pulse">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-full bg-surface-2" />
                  <div className="space-y-2 flex-1">
                    <div className="h-4 w-32 rounded bg-surface-2" />
                    <div className="h-3 w-24 rounded bg-surface-2" />
                  </div>
                </div>
              </Card>
            ))}
          </div>
        ) : tab === 'mine' ? (
          data.myStatuses.length === 0 ? (
            <Card className="p-10 text-center">
              <p className="text-sm font-semibold text-ink-primary">You have no active statuses</p>
              <p className="mt-1 text-xs text-ink-muted">
                Statuses disappear automatically after 24 hours.
              </p>
              <Button size="sm" onClick={() => setCreatorOpen(true)} className="mt-4">
                <Plus className="h-4 w-4" /> Create Status
              </Button>
            </Card>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {data.myStatuses.map((st, idx) => (
                <Card key={st._id} className="flex items-center justify-between gap-3 p-4">
                  <button
                    type="button"
                    onClick={() => setViewerState({ open: true, groups: myGroup, index: 0 })}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                  >
                    <div
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white overflow-hidden"
                      style={{ background: st.backgroundColor }}
                    >
                      {st.type === 'image' ? (
                        <img src={st.mediaUrl} alt="" className="h-full w-full object-cover" />
                      ) : st.type === 'video' ? (
                        <Video className="h-5 w-5" />
                      ) : (
                        <Type className="h-5 w-5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink-primary">
                        {st.text || st.caption || `${st.type.toUpperCase()} Status #${idx + 1}`}
                      </p>
                      <p className="text-xs text-ink-muted">
                        {st.viewCount} views ·{' '}
                        {st.createdAt ? format(new Date(st.createdAt), 'h:mm a') : ''}
                      </p>
                    </div>
                  </button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => handleDeleteMyStatus(st._id)}
                    className="text-ink-muted hover:text-status-err"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </Card>
              ))}
            </div>
          )
        ) : activeGroups.length === 0 ? (
          <Card className="p-10 text-center">
            <CircleDot className="mx-auto mb-2 h-8 w-8 text-accent-primary/60" />
            <p className="text-sm font-semibold text-ink-primary">No updates in this tab</p>
            <p className="mt-1 text-xs text-ink-muted">
              Check back later or publish your own status update.
            </p>
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {activeGroups.map((group, idx) => {
              const latest = group.statuses[group.statuses.length - 1];
              return (
                <Card
                  key={group.owner._id}
                  onClick={() => setViewerState({ open: true, groups: activeGroups, index: idx })}
                  className="flex items-center justify-between gap-3 p-4 transition-all hover:border-accent-primary/40 hover:shadow-md cursor-pointer"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div
                      className={`rounded-full p-0.5 ${
                        group.hasUnseen
                          ? 'ring-2 ring-accent-primary ring-offset-2 ring-offset-surface-1'
                          : 'ring-2 ring-border-subtle ring-offset-2 ring-offset-surface-1'
                      }`}
                    >
                      <Avatar
                        src={group.owner.avatar}
                        name={group.owner.name}
                        online={Boolean(group.owner.isOnline)}
                        showStatus
                        size="lg"
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-bold text-ink-primary">
                          {group.owner.name}
                        </p>
                        {group.hasUnseen && (
                          <Badge variant="default">{group.unseenCount} new</Badge>
                        )}
                      </div>
                      <p className="truncate text-xs text-ink-muted">
                        @{group.owner.username} ·{' '}
                        {group.latestAt ? format(new Date(group.latestAt), 'MMM d, h:mm a') : ''}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-ink-muted">
                    {latest?.type === 'video' ? (
                      <Video className="h-4 w-4 text-accent-primary" />
                    ) : latest?.type === 'image' ? (
                      <ImageIcon className="h-4 w-4 text-status-ok" />
                    ) : (
                      <Type className="h-4 w-4 text-accent-primary" />
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <StatusCreatorModal
        open={creatorOpen}
        onClose={() => setCreatorOpen(false)}
        onCreated={() => loadStatuses({ silent: true })}
      />

      <StatusViewerModal
        open={viewerState.open}
        groups={viewerState.groups}
        initialGroupIndex={viewerState.index}
        onClose={() => setViewerState((s) => ({ ...s, open: false }))}
        onMutated={() => loadStatuses({ silent: true })}
      />
    </div>
  );
}
