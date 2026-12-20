'use client';

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HardDrive, MessageSquare, PhoneCall, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';

const STORAGE_COLORS = ['#6366F1', '#14B8A6', '#3B82F6', '#F97316'];

export function formatBytes(bytes = 0) {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / 1024 ** idx;
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border-subtle bg-surface-1 px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-ink-primary">{label}</p>
      {payload.map((entry) => (
        <p key={entry.name} className="flex items-center gap-2 text-ink-muted">
          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: entry.color }} />
          <span>{entry.name}:</span>
          <span className="font-semibold text-ink-primary">{entry.value}</span>
        </p>
      ))}
    </div>
  );
}

export default function AnalyticsCharts({
  messageSeries = [],
  userSeries = [],
  callAnalytics = {},
  storageAnalytics = {},
  loading = false,
}) {
  const storageKinds = (storageAnalytics.byKind || []).filter((k) => k.files > 0 || k.bytes > 0);

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Message Analytics Chart */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-accent-primary" /> Message Analytics
          </CardTitle>
          <Badge variant="default">Total vs Media</Badge>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-64 animate-pulse rounded-xl bg-surface-2" />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={messageSeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="cwMsgGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366F1" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#6366F1" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="cwMediaGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#14B8A6" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#14B8A6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="total" name="Messages" stroke="#6366F1" strokeWidth={2} fill="url(#cwMsgGrad)" />
                  <Area type="monotone" dataKey="media" name="Media" stroke="#14B8A6" strokeWidth={2} fill="url(#cwMediaGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* User Activity Chart */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Users className="h-4 w-4 text-blue-500" /> User Activity
          </CardTitle>
          <Badge variant="secondary">Active Senders &amp; Signups</Badge>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-64 animate-pulse rounded-xl bg-surface-2" />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={userSeries} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="activeUsers" name="Active Senders" fill="#3B82F6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="signups" name="New Signups" fill="#6366F1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Audio & Video Call Analytics */}
      <Card>
        <CardHeader className="flex flex-wrap flex-row items-center justify-between gap-2 pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <PhoneCall className="h-4 w-4 text-teal-500" /> Audio &amp; Video Call Analytics
          </CardTitle>
          <div className="flex flex-wrap gap-1.5">
            <Badge variant="ok">{callAnalytics.completedCount || 0} completed</Badge>
            <Badge variant="err">{callAnalytics.missedCount || 0} missed</Badge>
            <Badge variant="secondary">Avg {callAnalytics.avgDurationSec || 0}s</Badge>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-64 animate-pulse rounded-xl bg-surface-2" />
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={callAnalytics.series || []} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                  <Tooltip content={<ChartTooltip />} />
                  <Bar dataKey="audio" name="Audio Calls" fill="#14B8A6" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="video" name="Video Calls" fill="#6366F1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="missed" name="Missed" fill="#F97316" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Storage Analytics */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <HardDrive className="h-4 w-4 text-orange-500" /> Storage Analytics
          </CardTitle>
          <Badge variant="warn">
            {formatBytes(storageAnalytics.totalBytes)} · {storageAnalytics.totalFiles || 0} files
          </Badge>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-64 animate-pulse rounded-xl bg-surface-2" />
          ) : storageKinds.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center text-xs text-ink-muted">
              <HardDrive className="mb-2 h-8 w-8 opacity-35" />
              No uploaded media or documents in this date range.
            </div>
          ) : (
            <div className="grid h-64 items-center gap-4 sm:grid-cols-2">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={storageKinds}
                      dataKey="files"
                      nameKey="kind"
                      innerRadius={45}
                      outerRadius={75}
                      paddingAngle={3}
                    >
                      {storageKinds.map((entry, idx) => (
                        <Cell key={entry.kind} fill={STORAGE_COLORS[idx % STORAGE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-2.5">
                {storageKinds.map((item, idx) => (
                  <div
                    key={item.kind}
                    className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-2 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: STORAGE_COLORS[idx % STORAGE_COLORS.length] }}
                      />
                      <span className="capitalize font-medium text-ink-primary">{item.kind}</span>
                    </div>
                    <span className="font-mono text-[11px] text-ink-muted">
                      {item.files} · {formatBytes(item.bytes)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
