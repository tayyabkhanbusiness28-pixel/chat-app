'use client';

import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Radio,
  Search,
  Shield,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatConversationTime } from '@/lib/utils';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

export default function ActivityTimeline({
  onlineList = [],
  recentActivity = [],
  pagination = { page: 1, totalPages: 1, total: 0 },
  search = '',
  onSearchChange,
  onPageChange,
  isAdmin = false,
  managedUsers = [],
  currentUserId = '',
  onToggleUserRole,
  loading = false,
}) {
  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Live Online Users */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Radio className="h-4 w-4 text-status-ok" /> Live Online Users
            </CardTitle>
            <Badge variant="ok">{onlineList.length} active</Badge>
          </CardHeader>
          <CardContent className="space-y-2.5 max-h-[380px] overflow-y-auto">
            {loading && <div className="h-32 animate-pulse rounded-xl bg-surface-2" />}
            {!loading && onlineList.length === 0 && (
              <p className="py-8 text-center text-xs text-ink-muted">No users currently online.</p>
            )}
            {onlineList.map((u) => (
              <div
                key={u._id}
                className="flex items-center justify-between rounded-xl border border-border-subtle bg-surface-2 p-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={u.avatar} name={u.name} online showStatus size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold">{u.name}</p>
                      {u.role === 'admin' && <Badge className="text-[10px]">Admin</Badge>}
                    </div>
                    <p className="truncate text-xs text-ink-muted">@{u.username}</p>
                  </div>
                </div>
                <Badge variant="ok">Online</Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Searchable & Paginated Recent Activity Timeline */}
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <Activity className="h-4 w-4 text-accent-secondary" /> Recent Activity
            </CardTitle>
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <Input
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search activity..."
                className="h-8 pl-8 pr-7 text-xs"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="absolute right-2 top-2 text-ink-muted hover:text-ink-primary cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <div className="h-48 animate-pulse rounded-xl bg-surface-2" />
            ) : recentActivity.length === 0 ? (
              <p className="py-10 text-center text-xs text-ink-muted">
                No matching activity records.
              </p>
            ) : (
              <div className="space-y-2">
                {recentActivity.map((act) => (
                  <div
                    key={act._id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-border-subtle bg-surface-2 p-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Avatar src={act.sender?.avatar} name={act.sender?.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold">
                          {act.sender?.name || 'User'}{' '}
                          <span className="font-normal text-ink-muted">
                            in {act.conversationName}
                          </span>
                        </p>
                        <p className="mt-0.5 truncate text-xs text-ink-muted">{act.content}</p>
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                      {formatConversationTime(act.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-border-subtle pt-3 text-xs text-ink-muted">
              <span>
                Page {pagination.page} of {pagination.totalPages} ({pagination.total} records)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => onPageChange(pagination.page - 1)}
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => onPageChange(pagination.page + 1)}
                >
                  Next <ChevronRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Role-Based Admin User Management */}
      {isAdmin && managedUsers.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-accent-primary" /> Admin Role Management
            </CardTitle>
            <Badge>RBAC Protected</Badge>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {managedUsers.map((u) => {
              const isSelf = String(u._id) === String(currentUserId);
              const nextRole = u.role === 'admin' ? 'user' : 'admin';
              return (
                <div
                  key={u._id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border-subtle bg-surface-2 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink-primary">{u.name}</p>
                    <p className="truncate text-[11px] text-ink-muted">{u.email}</p>
                  </div>
                  <Button
                    size="sm"
                    variant={u.role === 'admin' ? 'default' : 'secondary'}
                    disabled={isSelf}
                    onClick={() => onToggleUserRole?.(u._id, nextRole)}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    <Shield className="h-3 w-3" />
                    {u.role === 'admin' ? 'Admin' : 'Make Admin'}
                  </Button>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
