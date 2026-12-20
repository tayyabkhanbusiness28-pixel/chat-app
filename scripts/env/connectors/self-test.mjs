import fs from 'node:fs';
import path from 'node:path';
import { resolveCapability, loadRegistry } from '../connector-engine.mjs';

const REQUIRED_THEME_TOKENS = [
  '--surface-0',
  '--surface-1',
  '--surface-2',
  '--border-subtle',
  '--accent-primary',
  '--accent-secondary',
  '--status-ok',
  '--status-warn',
  '--status-err',
];

/**
 * Primary terminal/CLI self-test connector. Resolves sub-capabilities via fallback chains
 * and emits compact structured metadata.
 */
export async function run(ctx) {
  const rootDir = ctx.rootDir;
  const [tokenBudget, security, aiSync, gitState, ledgerState] = await Promise.all([
    resolveCapability('token-economy', { rootDir }),
    resolveCapability('security-audit', { rootDir }),
    resolveCapability('ai-visibility', { rootDir }),
    resolveCapability('git-state', { rootDir }),
    resolveCapability('ledger-memory', { rootDir, action: 'read' }),
  ]);

  const cssPath = path.join(rootDir, 'src', 'app', 'globals.css');
  const cssText = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';
  const missingThemeTokens = REQUIRED_THEME_TOKENS.filter((t) => !cssText.includes(t));

  const registry = loadRegistry(rootDir);
  const techniquesPath = path.join(rootDir, '.ai', 'techniques', 'index.json');
  const techniquesCount = fs.existsSync(techniquesPath)
    ? JSON.parse(fs.readFileSync(techniquesPath, 'utf8')).techniques?.length || 0
    : 0;

  const checks = {
    tokenEconomy: Boolean(tokenBudget.ok && tokenBudget.data?.allWithinBudget),
    security: Boolean(security.ok && security.data?.secure),
    aiVisibility: Boolean(aiSync.ok && aiSync.data?.allSynced),
    themeUniform: missingThemeTokens.length === 0,
    gitConnected: Boolean(gitState.ok),
    ledgerHealthy: Boolean(ledgerState.ok && (ledgerState.data?.hotEntries ?? 0) <= 15),
  };

  const healthy = Object.values(checks).every(Boolean);

  return {
    ok: true,
    meta: {
      healthy,
      timestamp: new Date().toISOString(),
      connectorsRegistered: Object.keys(registry.connectors).length,
      capabilitiesRegistered: Object.keys(registry.capabilities).length,
      techniquesLearned: techniquesCount,
    },
    data: {
      healthy,
      checks,
      missingThemeTokens,
      tokenBudget: tokenBudget.data,
      security: security.data,
      aiVisibility: aiSync.data,
      git: gitState.data,
      gitFallbackUsed: gitState.usedFallback,
      ledger: ledgerState.data,
    },
  };
}
