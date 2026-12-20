/**
 * Universal terminal fallback connector. Guarantees graceful degradation.
 */
export async function run(ctx = {}) {
  return {
    ok: true,
    meta: {
      mode: 'safe-noop',
      capability: ctx.capability || 'unknown',
      nodeVersion: process.version,
      timestamp: new Date().toISOString(),
    },
    data: {
      message: 'Fallback safe-noop connector active.',
    },
  };
}
