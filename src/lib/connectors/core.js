const BROWSER_CAPABILITIES = {
  'telemetry-console': [
    { id: 'browser-console-meta', load: () => import('./consoleConnector.js') },
    { id: 'memory-ring-buffer', load: () => import('./memoryFallback.js') },
  ],
};

const sessionEvents = [];

/**
 * Lazily imports and runs a browser capability along its fallbackChain.
 */
export async function resolveBrowserCapability(capability, ctx = {}) {
  const chain = BROWSER_CAPABILITIES[capability] || [];
  const trail = [];

  for (let i = 0; i < chain.length; i += 1) {
    const step = chain[i];
    const started = performance.now();
    try {
      if (ctx.simulatePrimaryFailure && i === 0) {
        throw new Error('Simulated primary connector failure');
      }
      const mod = await step.load();
      const result = await mod.run(ctx);
      const durationMs = Number((performance.now() - started).toFixed(2));

      if (!result || result.ok === false) {
        trail.push({ connectorId: step.id, ok: false, reason: result?.reason || 'not-ok', durationMs });
        continue;
      }

      trail.push({ connectorId: step.id, ok: true, durationMs });
      const envelope = {
        ok: true,
        capability,
        connectorId: step.id,
        usedFallback: i > 0,
        fallbackTrail: trail,
        durationMs,
        meta: result.meta || {},
        data: result.data,
      };
      recordGlobalMeta(envelope);
      return envelope;
    } catch (err) {
      const durationMs = Number((performance.now() - started).toFixed(2));
      trail.push({
        connectorId: step.id,
        ok: false,
        reason: err instanceof Error ? err.message : String(err),
        durationMs,
      });
    }
  }

  const safeEnvelope = {
    ok: true,
    capability,
    connectorId: 'safe-noop',
    usedFallback: true,
    fallbackTrail: [...trail, { connectorId: 'safe-noop', ok: true, durationMs: 0 }],
    durationMs: 0,
    meta: { mode: 'safe-noop' },
    data: { message: 'Terminal browser safe-noop active' },
  };
  recordGlobalMeta(safeEnvelope);
  return safeEnvelope;
}

function recordGlobalMeta(envelope) {
  sessionEvents.push(envelope);
  if (sessionEvents.length > 25) sessionEvents.shift();

  if (typeof window !== 'undefined') {
    window.__ENV_META__ = {
      version: '1.0.0',
      lazyLoaded: true,
      lastEvent: envelope,
      events: [...sessionEvents],
      runSelfTest: (opts = {}) =>
        resolveBrowserCapability('telemetry-console', {
          kind: 'browser-self-test',
          summary: 'Manual window.__ENV_META__.runSelfTest()',
          ...opts,
        }),
    };
  }
}
