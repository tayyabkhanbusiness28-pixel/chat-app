const memoryRing = [];
const MAX_RING_EVENTS = 25;

/**
 * Pure in-memory fallback connector when console/storage is unavailable.
 */
export async function run(ctx = {}) {
  const event = {
    ts: new Date().toISOString(),
    connector: 'memory-ring-buffer',
    kind: ctx.kind || 'telemetry',
    summary: ctx.summary || 'Fallback ring-buffer event',
    payload: ctx.payload || {},
  };

  memoryRing.push(event);
  if (memoryRing.length > MAX_RING_EVENTS) {
    memoryRing.splice(0, memoryRing.length - MAX_RING_EVENTS);
  }

  return {
    ok: true,
    meta: { inMemoryCount: memoryRing.length, ringLimit: MAX_RING_EVENTS },
    data: { event, history: [...memoryRing] },
  };
}
