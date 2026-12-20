'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FolderOpen,
  MessageSquare,
  MessagesSquare,
  Moon,
  Phone,
  Radio,
  RefreshCw,
  Shield,
  Sun,
  Users,
  UsersRound,
  Video,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useSocket } from '@/context/SocketContext';
import { useTheme } from '@/context/ThemeContext';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import StatCard from '@/components/dashboard/StatCard';
import SystemHealthPanel from '@/components/dashboard/SystemHealthPanel';
import ActivityTimeline from '@/components/dashboard/ActivityTimeline';

const AnalyticsCharts = dynamic(() => import('@/components/dashboard/AnalyticsCharts'), {
  ssr: false,
  loading: () => (
    <div className="grid gap-6 lg:grid-cols-2">
      {[1, 2, 3, 4].map((n) => (
        <div key={n} className="h-72 animate-pulse rounded-2xl border border-border-subtle bg-surface-1" />
      ))}
    </div>
  ),
});

const DATE_RANGES = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '90d', label: '90D' },
  { value: 'all', label: 'All' },
];

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { socket, connected } = useSocket();
  const { theme, toggleTheme } = useTheme();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [range, setRange] = useState('30d');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  const loadStats = useCallback(async () => {
    if (!user?._id) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        range,
        q: debouncedSearch,
        page: String(page),
        limit: '8',
      });
      const res = await fetch(`/api/dashboard?${params.toString()}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || 'Failed to load dashboard analytics');
        return;
      }
      setData(json);
    } catch {
      setError('Network error while fetching dashboard analytics.');
    } finally {
      setLoading(false);
    }
  }, [user?._id, range, debouncedSearch, page]);

  useEffect(() => {
    if (user?._id) loadStats();
  }, [user?._id, loadStats]);

  // Live Socket.IO online user presence updates without reloading page
  useEffect(() => {
    if (!socket) return undefined;
    const onPresence = () => {
      loadStats();
    };
    socket.on('user:presence', onPresence);
    return () => socket.off('user:presence', onPresence);
  }, [socket, loadStats]);

  async function handleExportCsv() {
    try {
      const params = new URLSearchParams({ range, q: debouncedSearch });
      const res = await fetch(`/api/dashboard/export?${params.toString()}`, {
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Export failed');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chatwave-analytics-${range}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Analytics CSV exported');
    } catch {
      toast.error('Failed to export CSV');
    }
  }

  async function handleToggleUserRole(targetUserId, nextRole) {
    const res = await fetch('/api/dashboard/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ userId: targetUserId, role: nextRole }),
    });
    const json = await res.json();
    if (!res.ok) {
      toast.error(json.error || 'Role update failed');
      return;
    }
    toast.success(`Updated ${json.user.name} to ${json.user.role}`);
    loadStats();
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-0 text-sm text-ink-muted">
        Loading ChatWave Dashboard...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface-0 p-4">
        <p className="text-sm text-ink-muted">Please sign in to access the ChatWave Dashboard.</p>
        <Link href="/login">
          <Button>Go to Login</Button>
        </Link>
      </div>
    );
  }

  const stats = data?.stats || {};
  const isAdmin = data?.role === 'admin' || user.role === 'admin';

  const primaryCards = [
    {
      label: 'Total Users',
      value: stats.totalUsers ?? 0,
      sublabel: 'Registered accounts',
      icon: Users,
      tone: 'purple',
    },
    {
      label: 'Online Users',
      value: stats.onlineUsers ?? 0,
      sublabel: connected ? 'Live Socket.IO presence' : 'Database presence',
      icon: Radio,
      tone: 'teal',
    },
    {
      label: 'Conversations',
      value: stats.totalConversations ?? 0,
      sublabel: `Range: ${range.toUpperCase()}`,
      icon: MessagesSquare,
      tone: 'blue',
    },
    {
      label: 'Total Messages',
      value: stats.totalMessages ?? 0,
      sublabel: isAdmin ? 'Platform-wide' : 'Your conversations',
      icon: MessageSquare,
      tone: 'orange',
    },
  ];

  const secondaryCards = [
    {
      label: 'Audio Calls',
      value: stats.audioCalls ?? 0,
      sublabel: 'WebRTC voice sessions',
      icon: Phone,
      tone: 'teal',
    },
    {
      label: 'Video Calls',
      value: stats.videoCalls ?? 0,
      sublabel: 'WebRTC HD video',
      icon: Video,
      tone: 'purple',
    },
    {
      label: 'Groups',
      value: stats.totalGroups ?? 0,
      sublabel: 'Active group rooms',
      icon: UsersRound,
      tone: 'blue',
    },
    {
      label: 'Shared Files',
      value: stats.sharedFiles ?? 0,
      sublabel: 'Media & documents',
      icon: FolderOpen,
      tone: 'orange',
    },
  ];

  return (
    <div className="figma-grid min-h-screen bg-surface-0 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        {/* Section 1: Header with Back to Chats, Date Filters, Export CSV & Refresh */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-border-subtle bg-surface-1 p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" /> Back to Chats
              </Button>
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                  ChatWave Analytics Dashboard
                </h1>
                <Badge variant={isAdmin ? 'default' : 'secondary'} className="gap-1">
                  <Shield className="h-3 w-3" />
                  {isAdmin ? 'Admin' : 'Member'}
                </Badge>
              </div>
              <p className="text-xs text-ink-muted">
                Real-time MongoDB aggregations, WebRTC telemetry &amp; Socket.IO health
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-border-subtle bg-surface-2 p-1">
              {DATE_RANGES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => {
                    setRange(r.value);
                    setPage(1);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                    range === r.value
                      ? 'bg-accent-primary text-white shadow-xs'
                      : 'text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            {isAdmin && (
              <Button variant="secondary" size="sm" onClick={handleExportCsv}>
                <Download className="h-3.5 w-3.5" /> Export CSV
              </Button>
            )}

            <Button variant="secondary" size="sm" onClick={loadStats} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>

            <Button variant="ghost" size="icon" onClick={toggleTheme} title="Toggle Theme">
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        {error && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-status-err/40 bg-status-err/10 p-4 text-xs text-status-err">
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error}
            </span>
            <Button size="sm" variant="secondary" onClick={loadStats}>
              Retry
            </Button>
          </div>
        )}

        {/* Section 2: Primary KPI Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {primaryCards.map((c) => (
            <StatCard key={c.label} {...c} loading={loading && !data} />
          ))}
        </section>

        {/* Section 3: Secondary KPI Cards (Calls, Groups, Shared Files) */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {secondaryCards.map((c) => (
            <StatCard key={c.label} {...c} loading={loading && !data} />
          ))}
        </section>

        {/* Sections 6, 7, 8, 11: Recharts Analytics & Storage */}
        <AnalyticsCharts
          messageSeries={data?.messageSeries}
          userSeries={data?.userSeries}
          callAnalytics={data?.callAnalytics}
          storageAnalytics={data?.storageAnalytics}
          loading={loading && !data}
        />

        {/* Sections 9, 10, 12: MongoDB Status, Socket.IO Status, System Notifications */}
        <SystemHealthPanel
          systemStatus={data?.systemStatus}
          systemNotifications={data?.systemNotifications}
          socketConnected={connected}
          loading={loading && !data}
        />

        {/* Sections 4 & 5: Live Online Users, Searchable Paginated Activity & Admin Roles */}
        <ActivityTimeline
          onlineList={data?.onlineList}
          recentActivity={data?.recentActivity}
          pagination={data?.activityPagination}
          search={search}
          onSearchChange={setSearch}
          onPageChange={setPage}
          isAdmin={isAdmin}
          managedUsers={data?.managedUsers}
          currentUserId={user._id}
          onToggleUserRole={handleToggleUserRole}
          loading={loading && !data}
        />
      </div>
    </div>
  );
}
