'use client';

import { useState } from 'react';
import Link from 'next/link';
import { KeyRound, Mail, Loader2, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [devToken, setDevToken] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || 'Request failed');
        return;
      }
      toast.success(data.message);
      if (data.devResetToken) setDevToken(data.devResetToken);
    } catch {
      toast.error('Network error.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="figma-grid flex min-h-screen items-center justify-center bg-surface-0 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-secondary/15 text-accent-secondary">
            <KeyRound className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl font-bold">Reset Your Password</CardTitle>
          <p className="text-xs text-ink-muted">
            Enter your registered email to generate a 15-minute reset token.
          </p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-muted" />
              <Input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="pl-9"
              />
            </div>
            <Button type="submit" disabled={submitting} className="w-full">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Generate Reset Token
            </Button>
          </form>

          {devToken && (
            <div className="mt-4 rounded-xl border border-status-ok/40 bg-status-ok/10 p-3 text-xs">
              <p className="font-semibold text-status-ok">Development Reset Token Ready</p>
              <code className="mt-1 block break-all font-mono text-[11px] text-ink-primary">
                {devToken}
              </code>
              <Link
                href={`/reset-password?token=${encodeURIComponent(devToken)}`}
                className="mt-2 inline-flex items-center gap-1 font-semibold text-accent-primary hover:underline"
              >
                Continue to Reset Password <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )}

          <p className="mt-5 text-center text-xs text-ink-muted">
            <Link href="/login" className="font-semibold text-accent-primary hover:underline">
              Back to Sign In
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
