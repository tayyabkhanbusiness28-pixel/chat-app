'use client';

import { Bell, Database, Radio, Wifi } from 'lucide-react';
import { formatConversationTime } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function SystemHealthPanel({
  systemStatus = {},
  systemNotifications = [],
  socketConnected = false,
  loading = false,
}) {
  const mongo = systemStatus.mongodb || {};
  const sio = systemStatus.socketIo || {};
  const wsActive = Boolean(sio.active || socketConnected);

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      {/* MongoDB Connection Status */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Database className="h-4 w-4 text-teal-500" /> MongoDB Status
          </CardTitle>
          <Badge variant={mongo.connected ? 'ok' : 'err'}>
            {mongo.connected ? 'Connected' : 'Disconnected'}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          {loading ? (
            <div className="h-20 animate-pulse rounded-xl bg-surface-2" />
          ) : (
            <>
              <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
                <span className="text-ink-muted">Database</span>
                <span className="font-mono font-semibold text-ink-primary">
                  {mongo.database || 'chatwave'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
                <span className="text-ink-muted">Ping Latency</span>
                <span className="font-mono font-semibold text-status-ok">
                  {mongo.pingMs !== null && mongo.pingMs !== undefined ? `${mongo.pingMs} ms` : 'n/a'}
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Socket.IO Server Status */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Wifi className="h-4 w-4 text-accent-primary" /> Socket.IO Server
          </CardTitle>
          <Badge variant={wsActive ? 'ok' : 'warn'}>
            {wsActive ? 'WebSocket Live' : 'REST Fallback'}
          </Badge>
        </CardHeader>
        <CardContent className="space-y-2.5 text-xs">
          {loading ? (
            <div className="h-20 animate-pulse rounded-xl bg-surface-2" />
          ) : (
            <>
              <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
                <span className="text-ink-muted">Active Sockets</span>
                <span className="font-mono font-semibold text-ink-primary">
                  {sio.connections ?? 0}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
                <span className="text-ink-muted">Active Call Rooms</span>
                <span className="flex items-center gap-1.5 font-mono font-semibold text-ink-primary">
                  <Radio className="h-3 w-3 text-accent-secondary" />
                  {sio.activeCalls ?? 0}
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* System Notifications */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Bell className="h-4 w-4 text-orange-500" /> System Notifications
          </CardTitle>
          <Badge variant="secondary">{systemNotifications.length}</Badge>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-20 animate-pulse rounded-xl bg-surface-2" />
          ) : systemNotifications.length === 0 ? (
            <p className="py-5 text-center text-xs text-ink-muted">No system alerts.</p>
          ) : (
            <div className="max-h-36 space-y-2 overflow-y-auto pr-1">
              {systemNotifications.slice(0, 5).map((n) => (
                <div
                  key={n._id}
                  className="flex items-start justify-between gap-2 rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink-primary">{n.title}</p>
                    <p className="truncate text-[11px] text-ink-muted">{n.body}</p>
                  </div>
                  <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                    {formatConversationTime(n.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
