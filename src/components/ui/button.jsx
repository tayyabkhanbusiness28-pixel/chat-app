'use client';

import { forwardRef } from 'react';
import { cn } from '@/lib/utils';

const VARIANT_CLASSES = {
  default: 'bg-accent-primary text-white hover:opacity-90 shadow-sm',
  secondary: 'bg-surface-2 text-ink-primary border border-border-subtle hover:border-accent-secondary',
  outline: 'border border-border-subtle bg-transparent text-ink-primary hover:bg-surface-2',
  ghost: 'bg-transparent text-ink-muted hover:bg-surface-2 hover:text-ink-primary',
  destructive: 'bg-status-err text-white hover:opacity-90',
};

const SIZE_CLASSES = {
  default: 'h-9 px-4 py-2 text-sm',
  sm: 'h-8 px-3 text-xs',
  lg: 'h-10 px-6 text-sm',
  icon: 'h-9 w-9 p-0',
};

export const Button = forwardRef(function Button(
  { className, variant = 'default', size = 'default', type = 'button', ...props },
  ref
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-primary/60 disabled:pointer-events-none disabled:opacity-50 cursor-pointer',
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.default,
        SIZE_CLASSES[size] || SIZE_CLASSES.default,
        className
      )}
      {...props}
    />
  );
});
