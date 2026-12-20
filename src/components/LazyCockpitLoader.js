'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';

const LazyMetadataConsole = dynamic(() => import('./MetadataConsole'), {
  ssr: false,
  loading: () => (
    <div className="mt-4 rounded-xl border border-border-subtle bg-surface-1 p-5 font-mono text-xs text-ink-muted">
      Lazy-loading Metadata Console chunk...
    </div>
  ),
});

export default function LazyCockpitLoader() {
  const [open, setOpen] = useState(false);

  return (
    <section className="rounded-2xl border border-border-subtle bg-surface-1 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-accent-secondary">
            Zero-Bloat Dynamic Boundary
          </p>
          <h2 className="mt-1 text-lg font-semibold text-ink-primary">
            On-Demand Self-Test &amp; Fallback Console
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            Deferred with <code className="font-mono text-xs text-ink-primary">next/dynamic</code> so initial page load stays minimal until inspected.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="rounded-xl bg-accent-primary px-4 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90 cursor-pointer"
        >
          {open ? 'Unload / Hide Console' : 'Lazy-Load Metadata Console'}
        </button>
      </div>

      {open && <LazyMetadataConsole />}
    </section>
  );
}
