'use client';

import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Phone,
  PhoneMissed,
  RefreshCw,
  Video,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs } from '@/components/ui/tabs';
import { formatCallTimer } from './CallTimer';

export default function CallHistory({ onCallback }) {
  const { user } = useAuth();
  const [calls, setCalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  async function loadCalls() {
    setLoading(true);
    try {
      const qs =
        filter === 'missed'
          ? '?missed=true'
          : filter === 'audio' || filter === 'video'
          ? `?type=${filter}`
          : '';
      const res = await fetch(`/api/calls${qs}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setCalls(data.calls || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (user?._id) loadCalls();
  }, [user?._id, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-80">
          <Tabs
            value={filter}
            onChange={setFilter}
            tabs={[
              { value: 'all', label: 'All' },
              { value: 'audio', label: 'Audio' },
              { value: 'video', label: 'Video' },
              { value: 'missed', label: 'Missed' },
            ]}
          />
        </div>
        <Button variant="secondary" size="sm" onClick={loadCalls} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {loading && <p className="py-8 text-center text-xs text-ink-muted">Loading call history...</p>}

      {!loading && calls.length === 0 && (
        <div className="rounded-2xl border border-border-subtle bg-surface-1 py-12 text-center">
          <Phone className="mx-auto h-8 w-8 text-ink-muted/40" />
          <p className="mt-2 text-sm font-semibold text-ink-primary">No calls recorded yet</p>
          <p className="mt-0.5 text-xs text-ink-muted">
            Start an audio or video call from any chat header.
          </p>
        </div>
      )}

      <div className="space-y-2">
        {calls.map((c) => {
          const isOutgoing = String(c.callerId?._id || c.callerId) === String(user?._id);
          const peer = c.isGroupCall
            ? {
                name: c.conversationId?.group?.name || 'Group Call',
                avatar: c.conversationId?.group?.avatar || '',
              }
            : isOutgoing
            ? c.receiverId
            : c.callerId;

          const isMissed = c.missedCall || c.callStatus === 'missed' || c.callStatus === 'busy';

          return (
            <div
              key={c._id}
              className="flex items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-1 px-4 py-3 transition-colors hover:bg-surface-2/60"
            >
              <div className="flex items-center gap-3 min-w-0">
                <Avatar src={peer?.avatar} name={peer?.name} size="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-semibold text-ink-primary">
                      {peer?.name || 'ChatWave User'}
                    </p>
                    <Badge variant={isMissed ? 'err' : 'secondary'} className="text-[10px]">
                      {c.callStatus}
                    </Badge>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                    {isMissed ? (
                      <PhoneMissed className="h-3.5 w-3.5 text-status-err" />
                    ) : isOutgoing ? (
                      <ArrowUpRight className="h-3.5 w-3.5 text-status-ok" />
                    ) : (
                      <ArrowDownLeft className="h-3.5 w-3.5 text-accent-secondary" />
                    )}
                    <span>{c.callType === 'video' ? 'Video call' : 'Audio call'}</span>
                    {c.duration > 0 && <span>· {formatCallTimer(c.duration)}</span>}
                    <span>· {format(new Date(c.createdAt), 'MMM d, HH:mm')}</span>
                  </div>
                </div>
              </div>

              {onCallback && c.conversationId?._id && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onCallback(c.conversationId, c.callType)}
                >
                  {c.callType === 'video' ? (
                    <Video className="h-3.5 w-3.5 text-accent-primary" />
                  ) : (
                    <Phone className="h-3.5 w-3.5 text-status-ok" />
                  )}
                  Call Back
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
