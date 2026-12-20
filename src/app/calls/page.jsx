'use client';

import Link from 'next/link';
import { ArrowLeft, BarChart3, Moon, PhoneCall, Sun } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useCall } from '@/components/calls/CallProvider';
import CallHistory from '@/components/calls/CallHistory';
import { Button } from '@/components/ui/button';

export default function CallsPage() {
  const { user, loading } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { startCall, startGroupCall } = useCall();

  async function handleCallback(conv, type) {
    try {
      const res = await fetch(`/api/conversations/${conv._id}`, {
        cache: 'no-store',
        credentials: 'same-origin',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.conversation) {
        toast.error(data.error || 'Unable to start call for this conversation.');
        return;
      }
      if (data.conversation.isGroup) {
        startGroupCall(data.conversation, type);
      } else {
        startCall(data.conversation, type);
      }
    } catch {
      toast.error('Network error while initiating callback.');
    }
  }

  if (loading) {
    return (
      <div className="figma-grid flex min-h-screen items-center justify-center bg-surface-0 text-sm text-ink-muted">
        Loading ChatWave Call History...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="figma-grid flex min-h-screen flex-col items-center justify-center gap-4 bg-surface-0 p-4">
        <p className="text-sm text-ink-muted">Please sign in to view your call history.</p>
        <Link href="/login">
          <Button>Go to Login</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="figma-grid min-h-screen bg-surface-0 p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-border-subtle bg-surface-1 p-5 shadow-sm">
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/">
              <Button variant="secondary" size="sm">
                <ArrowLeft className="h-4 w-4" /> Back to Chats
              </Button>
            </Link>

            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-primary/15 text-accent-primary shadow-xs">
                <PhoneCall className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold tracking-tight text-ink-primary sm:text-2xl">
                  Call History
                </h1>
                <p className="text-xs text-ink-muted">
                  Recent audio &amp; video WebRTC calls with instant callback
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/dashboard">
              <Button variant="ghost" size="sm">
                <BarChart3 className="h-4 w-4 text-accent-primary" />
                <span className="hidden sm:inline">Analytics</span>
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
        </header>

        <CallHistory onCallback={handleCallback} />
      </div>
    </div>
  );
}
