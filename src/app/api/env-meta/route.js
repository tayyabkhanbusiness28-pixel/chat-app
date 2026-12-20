import fs from 'node:fs/promises';
import path from 'node:path';
import { connection } from 'next/server';

async function statSafe(label, filePath) {
  try {
    const stat = await fs.stat(filePath);
    return { file: label, bytes: stat.size };
  } catch {
    return { file: label, bytes: 0 };
  }
}

function parseRecentLedger(markdown) {
  return markdown
    .split(/\r?\n/)
    .filter((line) => line.startsWith('| 20'))
    .slice(-5)
    .map((line) => {
      const cols = line
        .split('|')
        .slice(1, -1)
        .map((c) => c.trim());
      return {
        timestamp: cols[0] || '',
        git: cols[1] || '',
        kind: cols[2] || '',
        summary: cols[3] || '',
        connector: cols[4] || '',
        status: cols[5] || '',
      };
    });
}

export async function GET() {
  await connection();
  const root = process.cwd();

  const [registryRaw, ledgerRaw, techniquesRaw, ...hotStats] = await Promise.all([
    fs.readFile(path.join(root, '.ai', 'connectors', 'registry.json'), 'utf8'),
    fs.readFile(path.join(root, '.ai', 'LEDGER.md'), 'utf8'),
    fs.readFile(path.join(root, '.ai', 'techniques', 'index.json'), 'utf8'),
    statSafe('AGENTS.md', path.join(root, 'AGENTS.md')),
    statSafe('.ai/LEDGER.md', path.join(root, '.ai', 'LEDGER.md')),
    statSafe('.ai/connectors/registry.json', path.join(root, '.ai', 'connectors', 'registry.json')),
    statSafe('CLAUDE.md', path.join(root, 'CLAUDE.md')),
    statSafe('.cursorrules', path.join(root, '.cursorrules')),
    statSafe('.github/copilot-instructions.md', path.join(root, '.github', 'copilot-instructions.md')),
    statSafe('.gemini/GEMINI.md', path.join(root, '.gemini', 'GEMINI.md')),
  ]);

  const registry = JSON.parse(registryRaw);
  const techniques = JSON.parse(techniquesRaw);
  const totalHotBytes = hotStats.reduce((sum, f) => sum + f.bytes, 0);

  return Response.json({
    ok: true,
    timestamp: new Date().toISOString(),
    environment: {
      mode: 'lazy-load-mini-llm',
      connectorsCount: Object.keys(registry.connectors || {}).length,
      capabilities: Object.entries(registry.capabilities || {}).map(([name, cfg]) => ({
        name,
        primary: cfg.primary,
        fallbackChain: cfg.fallbackChain,
      })),
      techniquesCount: (techniques.techniques || []).length,
      recentTechniques: (techniques.techniques || []).slice(-3),
      recentLedger: parseRecentLedger(ledgerRaw),
      tokenEconomy: {
        totalHotBytes,
        estimatedHotTokens: Math.ceil(totalHotBytes / 4),
        hotFiles: hotStats,
      },
    },
  });
}
