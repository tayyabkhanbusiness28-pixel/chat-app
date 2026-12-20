const STORAGE_KEY = 'mini_llm_meta_ring_v1';
const MAX_RING_EVENTS = 25;

/**
 * Primary browser console & localStorage ring-buffer metadata connector.
 */
export async function run(ctx = {}) {
  if (typeof window === 'undefined') {
    return { ok: false, reason: 'window-unavailable' };
  }

  const event = {
    ts: new Date().toISOString(),
    connector: 'browser-console-meta',
    kind: ctx.kind || 'telemetry',
    summary: ctx.summary || 'Self-test metadata check',
    payload: ctx.payload || {},
  };

  let persisted = false;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const list = raw ? JSON.parse(raw) : [];
    const next = [...(Array.isArray(list) ? list : []), event].slice(-MAX_RING_EVENTS);
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    persisted = true;
  } catch {
    persisted = false;
  }

  if (typeof console !== 'undefined' && typeof console.info === 'function') {
    console.info('[mini-llm:meta]', event);
  }

  return {
    ok: true,
    meta: { persistedToStorage: persisted, ringLimit: MAX_RING_EVENTS },
    data: event,
  };
}
