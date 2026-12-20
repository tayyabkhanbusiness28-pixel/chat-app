import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const MAX_HOT_ENTRIES = 15;

const LEDGER_HEADER = `# Rolling Change Ledger (Hot Window: Max ${MAX_HOT_ENTRIES} Entries)

> **AI Rule**: Read this file to see recent changes without exhausting tokens.
> Older entries auto-rotate to \`.ai/ledger-archive/YYYY-MM.jsonl\`. Never let this file exceed ${MAX_HOT_ENTRIES} rows.

| Timestamp (UTC) | Git | Kind | Summary | Connector / Technique | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |`;

function cleanCell(value) {
  return String(value || '')
    .replace(/\|/g, '/')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function getGitSha(rootDir) {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return 'uncommitted';
  }
}

export function parseLedgerRows(content) {
  return content
    .split(/\r?\n/)
    .filter((line) => line.startsWith('| 20'))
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

function formatRow(entry) {
  return `| ${cleanCell(entry.timestamp)} | ${cleanCell(entry.git)} | ${cleanCell(entry.kind)} | ${cleanCell(entry.summary)} | ${cleanCell(entry.connector)} | ${cleanCell(entry.status)} |`;
}

/**
 * Reads or appends to the rolling hot ledger and rotates overflow to .ai/ledger-archive/.
 */
export async function run(ctx = {}) {
  const rootDir = ctx.rootDir;
  const ledgerPath = path.join(rootDir, '.ai', 'LEDGER.md');
  const archiveDir = path.join(rootDir, '.ai', 'ledger-archive');

  const existingContent = fs.existsSync(ledgerPath) ? fs.readFileSync(ledgerPath, 'utf8') : '';
  const rows = parseLedgerRows(existingContent);
  let rotatedCount = 0;

  if (ctx.action === 'append' && ctx.summary) {
    const entry = {
      timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      git: ctx.git || getGitSha(rootDir),
      kind: ctx.kind || 'chore',
      summary: ctx.summary,
      connector: ctx.connector ? `\`${ctx.connector}\`` : '`rolling-ledger-connector`',
      status: ctx.status || 'verified',
    };
    rows.push(entry);
  }

  if (rows.length > MAX_HOT_ENTRIES) {
    fs.mkdirSync(archiveDir, { recursive: true });
    const overflow = rows.splice(0, rows.length - MAX_HOT_ENTRIES);
    rotatedCount = overflow.length;
    const buckets = new Map();
    for (const item of overflow) {
      const month = (item.timestamp || new Date().toISOString()).slice(0, 7) || 'archive';
      if (!buckets.has(month)) buckets.set(month, []);
      buckets.get(month).push(JSON.stringify(item));
    }
    for (const [month, lines] of buckets.entries()) {
      const archiveFile = path.join(archiveDir, `${month}.jsonl`);
      fs.appendFileSync(archiveFile, `${lines.join('\n')}\n`, 'utf8');
    }
  }

  if (ctx.action === 'append' || rotatedCount > 0 || !fs.existsSync(ledgerPath)) {
    const nextContent = `${LEDGER_HEADER}\n${rows.map(formatRow).join('\n')}\n`;
    fs.writeFileSync(ledgerPath, nextContent, 'utf8');
  }

  return {
    ok: true,
    meta: { hotEntries: rows.length, maxHotEntries: MAX_HOT_ENTRIES, rotatedCount },
    data: { hotEntries: rows.length, maxHotEntries: MAX_HOT_ENTRIES, rotatedCount, recent: rows.slice(-5) },
  };
}
