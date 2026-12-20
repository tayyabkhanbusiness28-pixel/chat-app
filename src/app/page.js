'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import {
  ArrowRight,
  Lock,
  MessageSquareCode,
  Radio,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

const ChatWaveApp = dynamic(() => import('@/components/chat/ChatWaveApp'), {
  ssr: false,
  loading: () => (
    <div className="flex min-h-screen items-center justify-center bg-surface-0 text-sm text-ink-muted">
      Loading ChatWave workspace...
    </div>
  ),
});

const LazyCockpitLoader = dynamic(() => import('@/components/LazyCockpitLoader'), {
  ssr: false,
});

export default function Home() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-surface-0 text-sm text-ink-muted">
        Initializing ChatWave session...
      </div>
    );
  }

  if (user) {
    return <ChatWaveApp />;
  }

  return (
    <div className="figma-grid min-h-screen bg-surface-0 text-ink-primary">
      <main className="mx-auto flex max-w-5xl flex-col gap-10 px-4 py-12 sm:px-8">
        <nav className="flex items-center justify-between rounded-2xl border border-border-subtle bg-surface-1 px-5 py-3.5 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-primary text-white">
              <MessageSquareCode className="h-5 w-5" />
            </div>
            <span className="text-base font-bold tracking-tight">ChatWave</span>
            <Badge variant="ok" className="hidden sm:inline-flex">
              WebSocket + MongoDB
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">
                Sign In
              </Button>
            </Link>
            <Link href="/register">
              <Button size="sm">
                Get Started <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </nav>

        <section className="rounded-3xl border border-border-subtle bg-surface-1 p-8 shadow-sm sm:p-12">
          <Badge className="mb-4">Real-Time Messaging Platform</Badge>
          <h1 className="max-w-2xl text-3xl font-bold tracking-tight sm:text-5xl">
            Instant conversations, groups &amp; media with zero compromise.
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-ink-muted">
            ChatWave brings WhatsApp Web ergonomics to Next.js App Router, Socket.IO, and MongoDB:
            private &amp; group chats, typing &amp; read receipts, voice notes, file sharing,
            reactions, and HTTP-only JWT security.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/register">
              <Button size="lg">
                Create Free Account <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="secondary" size="lg">
                Sign In to Workspace
              </Button>
            </Link>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { icon: Zap, title: 'Real-Time Socket.IO', desc: 'Instant delivery, typing & read ticks' },
              { icon: Users, title: 'Group Workspaces', desc: 'Admin controls, roles & member management' },
              { icon: Radio, title: 'Voice & Media', desc: 'Photos, videos, docs & live voice notes' },
              { icon: ShieldCheck, title: 'JWT & CSP Security', desc: 'HTTP-only cookies, sanitized & rate-limited' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl border border-border-subtle bg-surface-2 p-4"
                >
                  <Icon className="h-5 w-5 text-accent-secondary" />
                  <h3 className="mt-2.5 text-sm font-semibold">{item.title}</h3>
                  <p className="mt-1 text-xs text-ink-muted">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </section>

        <LazyCockpitLoader />
      </main>
    </div>
  );
}
