'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { MessageSquareCode, User, AtSign, Mail, Lock, Loader2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function RegisterPage() {
  const router = useRouter();
  const { refreshMe } = useAuth();
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '' });
  const [submitting, setSubmitting] = useState(false);
  const [dbWarning, setDbWarning] = useState('');

  useEffect(() => {
    fetch('/api/health', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) {
          const data = await r.json().catch(() => ({}));
          if (data.dbError) setDbWarning(data.dbError);
        }
      })
      .catch(() => {});
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        toast.error(data.error || `Registration failed (${res.status})`);
        return;
      }
      const me = await refreshMe();
      if (!me) {
        toast.error('Session cookie could not be saved. Open this app directly in a standard browser tab.');
        return;
      }
      toast.success('Account created! Welcome to ChatWave.');
      router.push('/');
    } catch {
      toast.error('Network error during registration.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="figma-grid flex min-h-screen items-center justify-center bg-surface-0 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-primary/15 text-accent-primary">
            <MessageSquareCode className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl font-bold">Create ChatWave Account</CardTitle>
          <p className="text-xs text-ink-muted">
            Instant messaging, groups, voice notes &amp; file sharing
          </p>
        </CardHeader>
        <CardContent>
          {dbWarning && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-status-err/40 bg-status-err/10 p-3 text-xs text-status-err">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{dbWarning}</span>
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-medium text-ink-muted">Full Name</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                <Input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Alex Rivera"
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-ink-muted">Username</label>
              <div className="relative">
                <AtSign className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                <Input
                  required
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                  placeholder="alex_rivera"
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-ink-muted">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                <Input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="alex@example.com"
                  className="pl-9"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-ink-muted">Password (min 6 chars)</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                <Input
                  type="password"
                  required
                  minLength={6}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  placeholder="••••••••"
                  className="pl-9"
                />
              </div>
            </div>

            <Button type="submit" disabled={submitting} className="mt-1 w-full">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting ? 'Creating account...' : 'Create Account'}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-ink-muted">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-accent-primary hover:underline">
              Sign in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
