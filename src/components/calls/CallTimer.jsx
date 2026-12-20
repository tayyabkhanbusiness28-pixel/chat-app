'use client';

import { cn } from '@/lib/utils';

export function formatCallTimer(totalSec = 0) {
  const safe = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function CallTimer({ seconds = 0, statusLabel = '', className }) {
  return (
    <span className={cn('font-mono text-xs tracking-wider text-accent-secondary', className)}>
      {statusLabel || formatCallTimer(seconds)}
    </span>
  );
}
