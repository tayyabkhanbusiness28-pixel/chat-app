'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { format, startOfWeek, addDays, isSameDay } from 'date-fns';
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  MessageSquare,
  MessagesSquare,
  MoreHorizontal,
  Phone,
  Radio,
  RefreshCw,
  Search,
  Users,
  Video,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { cn, formatConversationTime } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { theme } = useTheme();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [chartMode, setChartMode] = useState('days'); // 'days' | 'months'
  const [selectedBarIdx, setSelectedBarIdx] = useState(null);
  const [weekDays, setWeekDays] = useState([]);

  useEffect(() => {
    const today = new Date();
    const monday = startOfWeek(today, { weekStartsOn: 1 });
    setWeekDays(
      Array.from({ length: 7 }, (_, idx) => {
        const d = addDays(monday, idx);
        return {
          short: format(d, 'EEEEEE'),
          dayNum: format(d, 'd'),
          isToday: isSameDay(d, today),
        };
      })
    );
  }, []);

  async function loadStats() {
    setLoading(true);
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user?._id) loadStats();
  }, [user?._id]);

  const series = useMemo(() => {
    if (!data) return [];
    return chartMode === 'months' ? data.monthlySeries || [] : data.dailySeries || [];
  }, [data, chartMode]);

  const peakIndex = useMemo(() => {
    if (!series.length) return 0;
    let maxIdx = 0;
    for (let i = 1; i < series.length; i += 1) {
      if ((series[i]?.count || 0) >= (series[maxIdx]?.count || 0)) maxIdx = i;
    }
    return maxIdx;
  }, [series]);

  const activeIdx = selectedBarIdx !== null && series[selectedBarIdx] ? selectedBarIdx : peakIndex;
  const activePoint = series[activeIdx] || { fullDate: 'Today', count: 0 };
  const maxBarValue = Math.max(1, ...series.map((s) => s.count || 0));

  const filteredActivity = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = data?.recentActivity || [];
    if (!q) return list.slice(0, 6);
    return list
      .filter(
        (act) =>
          (act.sender?.name || '').toLowerCase().includes(q) ||
          (act.conversationName || '').toLowerCase().includes(q) ||
          (act.content || '').toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [data?.recentActivity, search]);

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
  const lastThreeMonths = (data?.monthlySeries || []).slice(-3);
  const maxThreeMonth = Math.max(1, ...lastThreeMonths.map((m) => m.count || 0));

  const readRate = stats.readRatePercent ?? 100;
  const onlineShare = stats.onlineSharePercent ?? 0;
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference - (readRate / 100) * ringCircumference;

  return (
    <div className="min-h-screen bg-surface-0 p-4 text-ink-primary sm:p-6 lg:p-8">
      <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[1fr_330px]">
        {/* LEFT MAIN ANALYTICS COLUMN */}
        <div className="space-y-6 min-w-0">
          {/* Top Search + Back Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-1 items-center gap-3 min-w-[240px] max-w-md rounded-2xl border border-border-subtle/60 bg-surface-1 px-4 py-2 shadow-sm">
              <Search className="h-4 w-4 text-ink-muted shrink-0" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search activity, users, or chats..."
                className="h-7 border-none bg-transparent px-0 text-sm shadow-none focus-visible:ring-0"
              />
            </div>

            <div className="flex items-center gap-2">
              <Link href="/">
                <Button variant="secondary" size="sm" className="rounded-xl">
                  <ArrowLeft className="h-4 w-4" /> Chats
                </Button>
              </Link>
              <Button
                variant="secondary"
                size="sm"
                onClick={loadStats}
                disabled={loading}
                className="rounded-xl"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
            </div>
          </div>

          {/* Row 1: Top 4 Compact KPI Strip */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              {
                label: 'Total Users',
                value: stats.totalUsers ?? 0,
                sub: `${stats.onlineUsers ?? 0} online`,
                icon: Users,
                positive: true,
              },
              {
                label: 'Online Now',
                value: stats.onlineUsers ?? 0,
                sub: `${onlineShare}% active`,
                icon: Radio,
                positive: true,
              },
              {
                label: 'Conversations',
                value: stats.totalConversations ?? 0,
                sub: `${stats.totalGroups ?? 0} groups`,
                icon: MessagesSquare,
                positive: true,
              },
              {
                label: 'Total Messages',
                value: stats.totalMessages ?? 0,
                sub: `${readRate}% read`,
                icon: MessageSquare,
                positive: true,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex items-start gap-3 p-1">
                  <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-primary text-white shadow-xs">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ink-muted">{item.label}</p>
                    <p className="mt-0.5 text-2xl font-bold tracking-tight text-accent-primary">
                      {loading ? '—' : item.value}
                    </p>
                    <p className="text-[11px] font-medium text-ink-muted">{item.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Row 2: Messaging Growth Pill-Bar Chart */}
          <section className="rounded-3xl border border-border-subtle/60 bg-surface-1 p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-accent-primary">Messaging Growth</h2>
                <p className="text-xs text-ink-muted">Overall Real-Time Activity</p>
              </div>

              <div className="inline-flex items-center rounded-xl border border-border-subtle bg-surface-2 p-1">
                {['days', 'months'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setChartMode(mode);
                      setSelectedBarIdx(null);
                    }}
                    className={cn(
                      'rounded-lg px-3 py-1 text-xs font-medium capitalize transition-all cursor-pointer',
                      chartMode === mode
                        ? 'bg-accent-primary text-white shadow-xs'
                        : 'text-ink-muted hover:text-ink-primary'
                    )}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {/* Highlight Callout Pill */}
            <div className="mt-4 flex justify-center">
              <div className="rounded-2xl bg-accent-primary px-5 py-2.5 text-center text-white shadow-md">
                <p className="text-[11px] opacity-85">{activePoint.fullDate}</p>
                <p className="text-lg font-bold leading-tight">
                  {activePoint.count} {activePoint.count === 1 ? 'Message' : 'Messages'}
                </p>
              </div>
            </div>

            {/* Rounded Vertical Pill Bars */}
            <div className="mt-6 flex h-48 items-end justify-between gap-2 border-b border-border-subtle/70 px-2 pb-3 sm:gap-4">
              {series.map((point, idx) => {
                const ratio = point.count > 0 ? point.count / maxBarValue : 0.12;
                const heightPct = Math.max(16, Math.round(ratio * 100));
                const isSelected = idx === activeIdx;
                return (
                  <button
                    key={point.key}
                    type="button"
                    onClick={() => setSelectedBarIdx(idx)}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5 cursor-pointer"
                    title={`${point.fullDate}: ${point.count} messages`}
                  >
                    <span className="text-[10px] font-semibold text-ink-muted opacity-80 group-hover:opacity-100">
                      {point.count}
                    </span>
                    <div className="flex h-36 w-full items-end justify-center">
                      <span
                        style={{ height: `${heightPct}%` }}
                        className={cn(
                          'w-3.5 sm:w-4 rounded-full transition-all duration-300',
                          isSelected
                            ? 'bg-accent-primary shadow-md scale-105'
                            : 'bg-accent-primary/30 group-hover:bg-accent-primary/65'
                        )}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-2.5 flex justify-between px-2">
              {series.map((point, idx) => (
                <span
                  key={point.key}
                  className={cn(
                    'flex-1 text-center text-[11px]',
                    idx === activeIdx ? 'font-bold text-accent-primary' : 'text-ink-muted'
                  )}
                >
                  {point.label}
                </span>
              ))}
            </div>
          </section>

          {/* Row 3: 4 Floating Feature Stat Cards */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[
              { label: 'Group Chats', value: stats.totalGroups ?? 0, sub: 'Active rooms', icon: Users },
              { label: 'Total Calls', value: stats.totalCalls ?? 0, sub: `${stats.missedCalls ?? 0} missed`, icon: Phone },
              { label: 'Video Calls', value: stats.videoCalls ?? 0, sub: `${stats.audioCalls ?? 0} audio`, icon: Video },
              { label: 'Call Minutes', value: stats.totalCallMinutes ?? 0, sub: 'Talk duration', icon: Clock },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.label}
                  className="flex items-center gap-3 rounded-2xl border border-border-subtle/60 bg-surface-1 p-4 shadow-sm transition-transform hover:-translate-y-0.5"
                >
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-primary text-white shadow-xs">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-medium text-ink-muted">{card.label}</p>
                    <p className="text-lg font-bold text-accent-primary leading-tight">
                      {loading ? '—' : card.value}
                    </p>
                    <p className="truncate text-[10px] text-ink-muted">{card.sub}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Row 4: Recent Activity Table */}
          <section className="rounded-3xl border border-border-subtle/60 bg-surface-1 p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-ink-primary">Recent Activity</h3>
              <span className="text-xs text-ink-muted">Latest {filteredActivity.length}</span>
            </div>

            {filteredActivity.length === 0 ? (
              <p className="py-8 text-center text-xs text-ink-muted">
                No recent messages or calls match your filter.
              </p>
            ) : (
              <div className="divide-y divide-border-subtle/60">
                {filteredActivity.map((act) => (
                  <div
                    key={act._id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-[150px] flex-1">
                      <Avatar src={act.sender?.avatar} name={act.sender?.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-ink-primary">{act.content}</p>
                        <p className="truncate text-[11px] text-ink-muted">
                          {act.sender?.name || 'User'} · {act.conversationName}
                        </p>
                      </div>
                    </div>

                    <span className="font-mono text-[11px] text-ink-muted">
                      {formatConversationTime(act.createdAt)}
                    </span>

                    <Badge
                      variant={
                        act.status === 'Read'
                          ? 'ok'
                          : act.status === 'Call'
                          ? 'default'
                          : 'secondary'
                      }
                    >
                      {act.status}
                    </Badge>

                    <Link
                      href={act.type === 'call' ? '/calls' : '/'}
                      className="rounded-lg p-1 text-ink-muted hover:bg-surface-2 hover:text-ink-primary"
                      title="Open"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </Link>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT PROFILE & TELEMETRY COLUMN */}
        <aside className="space-y-5">
          {/* Profile Header */}
          <div className="flex items-center justify-between rounded-3xl border border-border-subtle/60 bg-surface-1 p-4 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <Avatar src={user?.avatar} name={user?.name} online showStatus size="md" />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-ink-primary">{user?.name}</p>
                <p className="truncate text-xs text-ink-muted">@{user?.username}</p>
              </div>
            </div>
            <Badge variant="secondary" className="capitalize">
              {theme}
            </Badge>
          </div>

          {/* 3 Action Cards with Indigo Chevron Buttons */}
          <div className="space-y-3">
            {[
              { label: 'Active Conversations', value: stats.totalConversations ?? 0, href: '/' },
              { label: 'Group Workspaces', value: stats.totalGroups ?? 0, href: '/' },
              { label: 'Call History Records', value: stats.totalCalls ?? 0, href: '/calls' },
            ].map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="flex items-center justify-between rounded-2xl border border-border-subtle/60 bg-surface-1 p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:border-accent-primary/40"
              >
                <div>
                  <p className="text-xs font-medium text-ink-muted">{item.label}</p>
                  <p className="mt-0.5 text-2xl font-bold text-accent-primary">
                    {loading ? '—' : item.value}
                  </p>
                </div>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-accent-primary text-white shadow-xs">
                  <ChevronRight className="h-4 w-4" />
                </span>
              </Link>
            ))}
          </div>

          {/* 3-Month Mini Analytics Card */}
          <div className="rounded-3xl border border-border-subtle/60 bg-surface-1 p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-bold text-accent-primary">Monthly Volume</h3>
              <Link href="/calls" className="text-ink-muted hover:text-ink-primary">
                <MoreHorizontal className="h-4 w-4" />
              </Link>
            </div>
            <div className="grid h-36 grid-cols-3 items-end gap-3">
              {lastThreeMonths.map((m) => {
                const h = Math.max(46, Math.round(((m.count || 0) / maxThreeMonth) * 100));
                return (
                  <div
                    key={m.key}
                    style={{ height: `${h}%` }}
                    className="flex flex-col items-center justify-end rounded-2xl border border-border-subtle/70 bg-surface-2 p-2.5 text-center"
                  >
                    <span className="text-sm font-bold text-ink-primary">{m.count}</span>
                    <span className="text-[11px] text-ink-muted">{m.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 7-Day Week Strip */}
          <div className="grid grid-cols-7 gap-1 rounded-2xl border border-border-subtle/60 bg-surface-1 p-3 text-center shadow-sm">
            {weekDays.map((wd) => (
              <div
                key={wd.dayNum}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-xl py-2 text-xs',
                  wd.isToday
                    ? 'bg-accent-primary text-white font-bold shadow-xs'
                    : 'text-ink-muted'
                )}
              >
                <span className="text-[10px]">{wd.short}</span>
                <span>{wd.dayNum}</span>
              </div>
            ))}
          </div>

          {/* Circular Engagement Donut + Online Progress */}
          <div className="rounded-3xl border border-border-subtle/60 bg-surface-1 p-5 shadow-sm">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-accent-primary">Read &amp; Presence</h3>
              <Badge variant="secondary">Live</Badge>
            </div>

            <div className="flex justify-center py-2">
              <div className="relative flex h-32 w-32 items-center justify-center">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 112 112">
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--surface-2)"
                    strokeWidth="12"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringDashOffset}
                  />
                </svg>
                <div className="absolute text-center">
                  <p className="text-2xl font-bold text-accent-primary">{readRate}%</p>
                  <p className="text-[10px] text-ink-muted">Read Rate</p>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-accent-primary">{onlineShare}%</span>
                <span className="text-ink-muted">
                  Online Users ({stats.onlineUsers ?? 0}/{stats.totalUsers ?? 0})
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
                <div
                  className="h-full rounded-full bg-accent-primary transition-all duration-500"
                  style={{ width: `${onlineShare}%` }}
                />
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
