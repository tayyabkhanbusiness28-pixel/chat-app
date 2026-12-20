import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const ROOT_DIR = process.cwd();
const REGISTRY_PATH = path.join(ROOT_DIR, '.ai', 'connectors', 'registry.json');

/**
 * Loads the compact connector registry without importing any connector code yet.
 */
export function loadRegistry(rootDir = ROOT_DIR) {
  const regPath = path.join(rootDir, '.ai', 'connectors', 'registry.json');
  return JSON.parse(fs.readFileSync(regPath, 'utf8'));
}

/**
 * Discovers existing capabilities and connectors matching a query string.
 */
export function discoverConnectors(query = '', rootDir = ROOT_DIR) {
  const registry = loadRegistry(rootDir);
  const q = query.trim().toLowerCase();

  const capabilities = Object.entries(registry.capabilities)
    .filter(([name, cfg]) => {
      if (!q) return true;
      return (
        name.toLowerCase().includes(q) ||
        cfg.description.toLowerCase().includes(q) ||
        cfg.fallbackChain.some((id) => id.toLowerCase().includes(q))
      );
    })
    .map(([name, cfg]) => ({ capability: name, ...cfg }));

  const connectors = Object.entries(registry.connectors)
    .filter(([id, cfg]) => {
      if (!q) return true;
      return (
        id.toLowerCase().includes(q) ||
        cfg.kind.toLowerCase().includes(q) ||
        cfg.runtime.toLowerCase().includes(q)
      );
    })
    .map(([id, cfg]) => ({ id, ...cfg }));

  return {
    policy: registry.policy,
    capabilities,
    connectors,
  };
}

/**
 * Lazily imports and executes the primary connector for a capability,
 * automatically walking its fallbackChain on failure.
 */
export async function resolveCapability(capabilityName, ctx = {}) {
  const rootDir = ctx.rootDir || ROOT_DIR;
  const registry = loadRegistry(rootDir);
  const cap = registry.capabilities[capabilityName];

  if (!cap) {
    return {
      ok: false,
      capability: capabilityName,
      connectorId: null,
      usedFallback: false,
      fallbackTrail: [],
      error: `Unknown capability: ${capabilityName}`,
    };
  }

  const chain = cap.fallbackChain?.length ? cap.fallbackChain : [cap.primary];
  const trail = [];

  for (let i = 0; i < chain.length; i += 1) {
    const connectorId = chain[i];
    const spec = registry.connectors[connectorId];
    const started = performance.now();

    if (!spec) {
      trail.push({ connectorId, ok: false, reason: 'missing-from-registry' });
      continue;
    }

    if (spec.runtime === 'browser') {
      trail.push({ connectorId, ok: false, reason: 'browser-only-runtime' });
      continue;
    }

    try {
      const moduleUrl = pathToFileURL(path.join(rootDir, spec.entry)).href;
      const mod = await import(moduleUrl);
      if (typeof mod.run !== 'function') {
        throw new Error(`Connector ${connectorId} does not export run(ctx)`);
      }

      const result = await mod.run({ ...ctx, rootDir, connectorId, capability: capabilityName });
      const durationMs = Number((performance.now() - started).toFixed(2));

      if (result && result.ok === false) {
        trail.push({ connectorId, ok: false, reason: result.reason || 'returned-not-ok', durationMs });
        continue;
      }

      trail.push({ connectorId, ok: true, durationMs });
      return {
        ok: true,
        capability: capabilityName,
        connectorId,
        usedFallback: i > 0,
        fallbackTrail: trail,
        durationMs,
        meta: result?.meta || {},
        data: result?.data ?? result,
      };
    } catch (err) {
      const durationMs = Number((performance.now() - started).toFixed(2));
      trail.push({
        connectorId,
        ok: false,
        reason: err instanceof Error ? err.message : String(err),
        durationMs,
      });
    }
  }

  return {
    ok: false,
    capability: capabilityName,
    connectorId: null,
    usedFallback: true,
    fallbackTrail: trail,
    error: `All connectors failed for capability: ${capabilityName}`,
  };
}
