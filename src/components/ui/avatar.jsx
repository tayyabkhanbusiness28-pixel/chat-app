'use client';

import { cn, getInitials } from '@/lib/utils';

export function Avatar({ src, name = '', online = false, showStatus = false, size = 'md', className }) {
  const sizes = {
    sm: 'h-8 w-8 text-xs',
    md: 'h-10 w-10 text-sm',
    lg: 'h-12 w-12 text-base',
    xl: 'h-16 w-16 text-xl',
  };

  return (
    <div className={cn('relative inline-flex shrink-0 items-center justify-center', className)}>
      {src ? (
        <img
          src={src}
          alt={name || 'Avatar'}
          className={cn(
            'rounded-full object-cover border border-border-subtle bg-surface-2',
            sizes[size] || sizes.md
          )}
        />
      ) : (
        <div
          className={cn(
            'flex items-center justify-center rounded-full bg-accent-primary/20 font-semibold text-accent-primary border border-accent-primary/30',
            sizes[size] || sizes.md
          )}
        >
          {getInitials(name)}
        </div>
      )}
      {showStatus && (
        <span
          className={cn(
            'absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full ring-2 ring-surface-1',
            online ? 'bg-status-ok' : 'bg-ink-muted/50'
          )}
        />
      )}
    </div>
  );
}
