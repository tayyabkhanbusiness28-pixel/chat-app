'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Moon, PhoneCall, Sun } from 'lucide-react';
import CallHistory from '@/components/calls/CallHistory';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';

export default function CallsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const { theme, toggleTheme } = useTheme();

  useEffect(() => {
    if (!loading && !user) {
      router.replace('/login');
    }
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="figma-grid flex min-h-screen items-center justify-center bg-surface-0">
        <div className="flex items-center gap-2 rounded-2xl border border-border-subtle bg-surface-1 px-5 py-3 text-sm text-ink-muted shadow-xs">
          <PhoneCall className="h-4 w-4 animate-pulse text-accent-primary" />
          Loading Call History...
        </div>
      </div>
    );
  }

  return (
    <div className="figma-grid min-h-screen bg-surface-0 p-4 sm:p-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle bg-surface-1 p-4 shadow-xs sm:p-5">
          <div className="flex items-center gap-3">
            <Link href="/">
              <Button variant="outline" size="sm" className="gap-1.5">
                <ArrowLeft className="h-4 w-4" />
                Back to Chats
              </Button>
            </Link>
            <div className="flex items-center gap-3 pl-1">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-primary/10 text-accent-primary">
                <PhoneCall className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold tracking-tight text-ink-primary sm:text-xl">
                  Call History
                </h1>
                <p className="text-xs text-ink-muted">
                  Audio &amp; video call logs synced with MongoDB and WebRTC callbacks
                </p>
              </div>
            </div>
          </div>

          <Button
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-accent-primary" />
            ) : (
              <Moon className="h-4 w-4 text-accent-primary" />
            )}
          </Button>
        </header>

        <CallHistory />
      </div>
    </div>
  );
}
