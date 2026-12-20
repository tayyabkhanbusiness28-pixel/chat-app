import fs from 'node:fs';
import path from 'node:path';
import { discoverConnectors, resolveCapability, ROOT_DIR } from './connector-engine.mjs';

function parseArgs(argv) {
  const [command = 'test', ...rest] = argv;
  const flags = {};
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = rest[i + 1];
      if (!next || next.startsWith('--')) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    }
  }
  return { command, flags };
}

async function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));

  if (command === 'test') {
    const result = await resolveCapability('self-test', { rootDir: ROOT_DIR });
    const payload = {
      connectorId: result.connectorId,
      usedFallback: result.usedFallback,
      durationMs: result.durationMs,
      ...result.meta,
      checks: result.data?.checks,
      findings: result.data?.security?.findings || [],
      missingThemeTokens: result.data?.missingThemeTokens || [],
      tokenStats: {
        totalBytes: result.data?.tokenBudget?.totalBytes,
        estimatedHotTokens: result.data?.tokenBudget?.estimatedHotTokens,
      },
      git: {
        branch: result.data?.git?.branch,
        head: result.data?.git?.head,
        dirtyFiles: result.data?.git?.dirtyFiles,
        hooksPath: result.data?.git?.hooksPath,
      },
      ledger: result.data?.ledger,
    };
    console.log(JSON.stringify(payload, null, 2));
    if (!result.ok || (flags.strict && !result.data?.healthy)) {
      process.exitCode = 1;
    }
    return;
  }

  if (command === 'meta') {
    if (flags.capability) {
      const res = await resolveCapability(String(flags.capability), { rootDir: ROOT_DIR });
      console.log(JSON.stringify(res, null, 2));
      if (!res.ok) process.exitCode = 1;
      return;
    }
    const discovery = discoverConnectors(typeof flags.query === 'string' ? flags.query : '', ROOT_DIR);
    console.log(JSON.stringify(discovery, null, 2));
    return;
  }

  if (command === 'record') {
    if (!flags.summary || typeof flags.summary !== 'string') {
      console.error('Usage: node scripts/env/cli.mjs record --summary "..." [--kind feat|fix|chore|learn] [--connector "..."]');
      process.exitCode = 1;
      return;
    }
    const res = await resolveCapability('ledger-memory', {
      rootDir: ROOT_DIR,
      action: 'append',
      summary: flags.summary,
      kind: typeof flags.kind === 'string' ? flags.kind : 'chore',
      connector: typeof flags.connector === 'string' ? flags.connector : 'rolling-ledger-connector',
      status: typeof flags.status === 'string' ? flags.status : 'verified',
    });
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (command === 'learn') {
    if (!flags.id || !flags.title || !flags.technique) {
      console.error('Usage: node scripts/env/cli.mjs learn --id slug --title "..." --technique "..." [--tags "a,b"] [--connector "..."]');
      process.exitCode = 1;
      return;
    }
    const idxPath = path.join(ROOT_DIR, '.ai', 'techniques', 'index.json');
    const idx = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
    const entry = {
      id: String(flags.id),
      title: String(flags.title),
      tags: typeof flags.tags === 'string' ? flags.tags.split(',').map((s) => s.trim()).filter(Boolean) : [],
      technique: String(flags.technique),
      connector: typeof flags.connector === 'string' ? flags.connector : 'cli-self-test',
      learnedAt: new Date().toISOString().slice(0, 10),
    };
    const existingIdx = idx.techniques.findIndex((t) => t.id === entry.id);
    if (existingIdx >= 0) idx.techniques[existingIdx] = entry;
    else idx.techniques.push(entry);
    idx.updatedAt = new Date().toISOString();
    fs.writeFileSync(idxPath, `${JSON.stringify(idx, null, 2)}\n`, 'utf8');

    const ledgerRes = await resolveCapability('ledger-memory', {
      rootDir: ROOT_DIR,
      action: 'append',
      kind: 'learn',
      summary: `Learned technique ${entry.id}: ${entry.title}`,
      connector: entry.connector,
      status: 'verified',
    });
    console.log(JSON.stringify({ ok: true, learned: entry, totalTechniques: idx.techniques.length, ledger: ledgerRes.meta }, null, 2));
    return;
  }

  if (command === 'query') {
    const tag = typeof flags.tag === 'string' ? flags.tag.toLowerCase() : '';
    const idxPath = path.join(ROOT_DIR, '.ai', 'techniques', 'index.json');
    const idx = JSON.parse(fs.readFileSync(idxPath, 'utf8'));
    const matches = idx.techniques.filter((t) => {
      if (!tag) return true;
      return (
        t.id.toLowerCase().includes(tag) ||
        t.title.toLowerCase().includes(tag) ||
        t.technique.toLowerCase().includes(tag) ||
        t.tags.some((tg) => tg.toLowerCase().includes(tag))
      );
    });
    console.log(JSON.stringify({ query: tag || '*', count: matches.length, matches }, null, 2));
    return;
  }

  if (command === 'sync-ai') {
    const res = await resolveCapability('ai-visibility', { rootDir: ROOT_DIR });
    console.log(JSON.stringify(res, null, 2));
    if (!res.data?.allSynced) process.exitCode = 1;
    return;
  }

  console.error(`Unknown command: ${command}`);
  process.exitCode = 1;
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
