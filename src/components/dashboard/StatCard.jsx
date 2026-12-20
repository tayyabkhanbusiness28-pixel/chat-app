'use client';

import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const TONE_CLASSES = {
  purple: 'bg-accent-primary/12 text-accent-primary',
  teal: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
  blue: 'bg-blue-500/12 text-blue-600 dark:text-blue-400',
  orange: 'bg-orange-500/12 text-orange-600 dark:text-orange-400',
};

export default function StatCard({
  label,
  value,
  sublabel = '',
  icon: Icon,
  tone = 'purple',
  loading = false,
}) {
  return (
    <Card className="transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      <CardContent className="flex items-center justify-between gap-3 p-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-ink-muted">{label}</p>
          {loading ? (
            <div className="mt-2 h-8 w-16 animate-pulse rounded-lg bg-surface-2" />
          ) : (
            <p className="mt-1 text-3xl font-bold tracking-tight text-ink-primary">{value}</p>
          )}
          {sublabel && <p className="mt-1 truncate text-[11px] text-ink-muted">{sublabel}</p>}
        </div>
        {Icon && (
          <div
            className={cn(
              'flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl',
              TONE_CLASSES[tone] || TONE_CLASSES.purple
            )}
          >
            <Icon className="h-6 w-6" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
