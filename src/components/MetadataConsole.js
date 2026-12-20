'use client';

import { useEffect, useState } from 'react';
import { resolveBrowserCapability } from '../lib/connectors/core';

export default function MetadataConsole() {
  const [serverMeta, setServerMeta] = useState(null);
  const [testResult, setTestResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  async function refreshMeta() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/env-meta', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setServerMeta(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load metadata');
    } finally {
      setLoading(false);
    }
  }

  async function triggerBrowserTest(simulateFailure = false) {
    const res = await resolveBrowserCapability('telemetry-console', {
      kind: simulateFailure ? 'fallback-drill' : 'console-self-test',
      summary: simulateFailure
        ? 'Simulated primary failure to verify automatic fallback chain'
        : 'Verified browser console & window.__ENV_META__ connector',
      simulatePrimaryFailure: simulateFailure,
    });
    setTestResult(res);
  }

  useEffect(() => {
    refreshMeta();
    triggerBrowserTest(false);
  }, []);

  return (
    <div className="mt-4 rounded-xl border border-border-subtle bg-surface-1 p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-accent-secondary">
            <span className="h-2 w-2 rounded-full bg-status-ok" />
            Lazy-Loaded Client Chunk Active
          </span>
          <h3 className="mt-1 text-base font-semibold text-ink-primary">
            Live Connector &amp; Metadata Self-Test Console
          </h3>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => triggerBrowserTest(false)}
            className="rounded-lg bg-accent-primary px-3 py-1.5 text-xs font-medium text-white transition-opacity hover:opacity-90 cursor-pointer"
          >
            Run Console Self-Test
          </button>
          <button
            type="button"
            onClick={() => triggerBrowserTest(true)}
            className="rounded-lg border border-status-warn/40 bg-status-warn/10 px-3 py-1.5 text-xs font-medium text-status-warn transition-colors hover:bg-status-warn/20 cursor-pointer"
          >
            Test Fallback Chain
          </button>
          <button
            type="button"
            onClick={refreshMeta}
            className="rounded-lg border border-border-subtle bg-surface-2 px-3 py-1.5 text-xs font-medium text-ink-primary transition-colors hover:border-accent-secondary cursor-pointer"
          >
            Refresh API Meta
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 rounded-lg border border-status-err/40 bg-status-err/10 p-3 font-mono text-xs text-status-err">
          Error loading /api/env-meta: {error}
        </div>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-border-subtle bg-surface-2 p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold text-ink-primary">
              Browser Connector Result (window.__ENV_META__)
            </span>
            {testResult && (
              <span
                className={`rounded px-2 py-0.5 font-mono text-[11px] font-medium ${
                  testResult.usedFallback
                    ? 'bg-status-warn/15 text-status-warn'
                    : 'bg-status-ok/15 text-status-ok'
                }`}
              >
                {testResult.usedFallback ? `FALLBACK: ${testResult.connectorId}` : `PRIMARY: ${testResult.connectorId}`}
              </span>
            )}
          </div>
          <pre className="mt-3 max-h-60 overflow-auto rounded border border-border-subtle bg-surface-0 p-3 font-mono text-[11px] leading-relaxed text-ink-muted">
            {testResult ? JSON.stringify(testResult, null, 2) : 'Initializing connector...'}
          </pre>
        </div>

        <div className="rounded-lg border border-border-subtle bg-surface-2 p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono text-xs font-semibold text-ink-primary">
              Server Hot Context &amp; Token Budget (/api/env-meta)
            </span>
            {serverMeta?.environment?.tokenEconomy && (
              <span className="rounded bg-accent-primary/15 px-2 py-0.5 font-mono text-[11px] font-medium text-accent-primary">
                ~{serverMeta.environment.tokenEconomy.estimatedHotTokens} hot tokens
              </span>
            )}
          </div>
          <pre className="mt-3 max-h-60 overflow-auto rounded border border-border-subtle bg-surface-0 p-3 font-mono text-[11px] leading-relaxed text-ink-muted">
            {loading
              ? 'Loading server metadata...'
              : JSON.stringify(serverMeta, null, 2)}
          </pre>
        </div>
      </div>
    </div>
  );
}
