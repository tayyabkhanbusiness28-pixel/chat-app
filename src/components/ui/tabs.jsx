'use client';

import { cn } from '@/lib/utils';

export function Tabs({ tabs, value, onChange, className }) {
  return (
    <div
      className={cn(
        'inline-flex w-full items-center gap-1 rounded-xl border border-border-subtle bg-surface-2 p-1',
        className
      )}
    >
      {tabs.map((tab) => {
        const active = value === tab.value;
        return (
          <button
            key={tab.value}
            type="button"
            onClick={() => onChange(tab.value)}
            className={cn(
              'flex-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer truncate',
              active
                ? 'bg-surface-1 text-ink-primary shadow-xs'
                : 'text-ink-muted hover:text-ink-primary'
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
