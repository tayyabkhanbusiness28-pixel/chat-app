'use client';

import { cn } from '@/lib/utils';

export function ScrollArea({ className, children, ...props }) {
  return (
    <div className={cn('overflow-y-auto overflow-x-hidden', className)} {...props}>
      {children}
    </div>
  );
}
