'use client';

import Link from 'next/link';
import { ArrowLeft, PhoneCall } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { useCall } from '@/components/calls/CallProvider';
import { Button } from '@/components/ui/button';
import CallHistory from '@/components/calls/CallHistory';

export default function CallsPage() {
  const { user, loading } = useAuth();
  const { startCall, startGroupCall } = useCall();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-0 text-sm text-ink-muted">
        Loading Call History...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface-0 p-4">
        <p className="text-sm text-ink-muted">Please sign in to view your call history.</p>
        <Link href="/login">
          <Button>Go to Login</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="figma-grid min-h-screen bg-surface-0 p-4 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" /> Back to Chats
              </Button>
            </Link>
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
                <PhoneCall className="h-5 w-5 text-accent-primary" />
                Call History
              </h1>
              <p className="text-xs text-ink-muted">
                Audio, video, and missed calls stored in MongoDB
              </p>
            </div>
          </div>
        </div>

        <CallHistory
          onCallback={async (conv, type) => {
            const res = await fetch(`/api/conversations/${conv._id}`, { cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            if (data.conversation?.isGroup) startGroupCall(data.conversation, type);
            else startCall(data.conversation, type);
          }}
        />
      </div>
    </div>
  );
}
