'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { MessageSquareCode, Lock, Mail, Loader2, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/context/AuthContext';
import { loginSchema } from '@/lib/validators';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function LoginPage() {
  const router = useRouter();
  const { refreshMe } = useAuth();
  const [dbWarning, setDbWarning] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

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

  async function onSubmit(values) {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const raw = await res.text();
      let data = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = {};
      }
      if (!res.ok) {
        toast.error(data.error || `Login failed (${res.status})`);
        return;
      }
      const me = await refreshMe();
      if (!me) {
        toast.error('Session cookie could not be saved. Open this app directly in a standard browser tab.');
        return;
      }
      toast.success(`Welcome back, ${data.user.name}!`);
      router.push('/');
    } catch {
      toast.error('Network error while signing in.');
    }
  }

  return (
    <div className="figma-grid flex min-h-screen items-center justify-center bg-surface-0 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-primary/15 text-accent-primary">
            <MessageSquareCode className="h-6 w-6" />
          </div>
          <CardTitle className="text-2xl font-bold">Sign in to ChatWave</CardTitle>
          <p className="text-xs text-ink-muted">
            Real-time encrypted session messaging with Socket.IO &amp; MongoDB
          </p>
        </CardHeader>
        <CardContent>
          {dbWarning && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-status-err/40 bg-status-err/10 p-3 text-xs text-status-err">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{dbWarning}</span>
            </div>
          )}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-ink-muted">Email Address</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                <Input
                  type="email"
                  placeholder="you@example.com"
                  className="pl-9"
                  {...register('email')}
                />
              </div>
              {errors.email && (
                <p className="text-[11px] text-status-err">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-ink-muted">Password</label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-accent-secondary hover:underline"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
                <Input
                  type="password"
                  placeholder="••••••••"
                  className="pl-9"
                  {...register('password')}
                />
              </div>
              {errors.password && (
                <p className="text-[11px] text-status-err">{errors.password.message}</p>
              )}
            </div>

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSubmitting ? 'Signing in...' : 'Sign In'}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-ink-muted">
            New to ChatWave?{' '}
            <Link href="/register" className="font-semibold text-accent-primary hover:underline">
              Create an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
