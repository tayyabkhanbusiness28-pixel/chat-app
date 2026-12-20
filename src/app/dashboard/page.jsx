'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity,
  ArrowLeft,
  MessageSquare,
  MessagesSquare,
  Radio,
  RefreshCw,
  Users,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { formatConversationTime } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function DashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  async function loadStats() {
    setLoading(true);
    try {
      const res = await fetch('/api/dashboard', { cache: 'no-store' });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user?._id) loadStats();
  }, [user?._id]);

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
  const metrics = [
    { label: 'Total Users', value: stats.totalUsers ?? 0, icon: Users, color: 'text-accent-primary' },
    { label: 'Online Users', value: stats.onlineUsers ?? 0, icon: Radio, color: 'text-status-ok' },
    {
      label: 'Conversations',
      value: stats.totalConversations ?? 0,
      icon: MessagesSquare,
      color: 'text-accent-secondary',
    },
    { label: 'Total Messages', value: stats.totalMessages ?? 0, icon: MessageSquare, color: 'text-status-warn' },
  ];

  return (
    <div className="figma-grid min-h-screen bg-surface-0 p-4 sm:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" /> Back to Chats
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold tracking-tight">ChatWave Analytics Dashboard</h1>
              <p className="text-xs text-ink-muted">
                Live MongoDB &amp; Socket.IO workspace telemetry
              </p>
            </div>
          </div>
          <Button variant="secondary" size="sm" onClick={loadStats} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((m) => {
            const Icon = m.icon;
            return (
              <Card key={m.label}>
                <CardContent className="flex items-center justify-between p-5">
                  <div>
                    <p className="text-xs font-medium text-ink-muted">{m.label}</p>
                    <p className="mt-1 text-3xl font-bold">{loading ? '—' : m.value}</p>
                  </div>
                  <div className={`rounded-2xl bg-surface-2 p-3 ${m.color}`}>
                    <Icon className="h-6 w-6" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Radio className="h-4 w-4 text-status-ok" /> Online Users
              </CardTitle>
              <Badge variant="ok">{data?.onlineList?.length || 0} active</Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              {(!data?.onlineList || data.onlineList.length === 0) && (
                <p className="py-6 text-center text-xs text-ink-muted">No users currently online.</p>
              )}
              {(data?.onlineList || []).map((u) => (
                <div
                  key={u._id}
                  className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-2 p-3"
                >
                  <div className="flex items-center gap-3">
                    <Avatar src={u.avatar} name={u.name} online showStatus size="sm" />
                    <div>
                      <p className="text-sm font-semibold">{u.name}</p>
                      <p className="text-xs text-ink-muted">@{u.username}</p>
                    </div>
                  </div>
                  <Badge variant="ok">Online</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Activity className="h-4 w-4 text-accent-secondary" /> Recent Activity
              </CardTitle>
              <Badge variant="secondary">Latest 12</Badge>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {(!data?.recentActivity || data.recentActivity.length === 0) && (
                <p className="py-6 text-center text-xs text-ink-muted">No recent activity yet.</p>
              )}
              {(data?.recentActivity || []).map((act) => (
                <div
                  key={act._id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-border-subtle bg-surface-2 p-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Avatar src={act.sender?.avatar} name={act.sender?.name} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">
                        {act.sender?.name || 'User'}{' '}
                        <span className="font-normal text-ink-muted">in {act.conversationName}</span>
                      </p>
                      <p className="mt-0.5 truncate text-xs text-ink-muted">{act.content}</p>
                    </div>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                    {formatConversationTime(act.createdAt)}
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
