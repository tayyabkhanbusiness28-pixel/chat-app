'use client';

import { cn } from '@/lib/utils';

const BADGE_VARIANTS = {
  default: 'bg-accent-primary/15 text-accent-primary border-accent-primary/30',
  secondary: 'bg-surface-2 text-ink-muted border-border-subtle',
  ok: 'bg-status-ok/15 text-status-ok border-status-ok/30',
  warn: 'bg-status-warn/15 text-status-warn border-status-warn/30',
  err: 'bg-status-err/15 text-status-err border-status-err/30',
};

export function Badge({ className, variant = 'default', children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
        BADGE_VARIANTS[variant] || BADGE_VARIANTS.default,
        className
      )}
      {...props}
    >
      {children}
    </span>
  );
}
