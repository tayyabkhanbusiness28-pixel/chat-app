import fs from 'node:fs';
import path from 'node:path';

const BUDGETS = [
  { file: 'AGENTS.md', maxBytes: 8192 },
  { file: '.ai/LEDGER.md', maxBytes: 6144, maxRows: 15 },
  { file: '.ai/connectors/registry.json', maxBytes: 8192 },
  { file: 'CLAUDE.md', maxBytes: 2048 },
  { file: '.cursorrules', maxBytes: 2048 },
  { file: '.github/copilot-instructions.md', maxBytes: 2048 },
  { file: '.gemini/GEMINI.md', maxBytes: 2048 },
];

/**
 * Checks byte and row budgets on hot AI context files so token cost stays O(1).
 */
export async function run(ctx) {
  const results = [];
  let totalBytes = 0;
  let allWithinBudget = true;

  for (const item of BUDGETS) {
    const absPath = path.join(ctx.rootDir, item.file);
    if (!fs.existsSync(absPath)) {
      results.push({ file: item.file, exists: false, withinBudget: false });
      allWithinBudget = false;
      continue;
    }

    const content = fs.readFileSync(absPath, 'utf8');
    const bytes = Buffer.byteLength(content, 'utf8');
    totalBytes += bytes;

    let rows = null;
    let withinBudget = bytes <= item.maxBytes;

    if (item.maxRows !== undefined) {
      rows = content
        .split(/\r?\n/)
        .filter((line) => line.startsWith('| 20')).length;
      if (rows > item.maxRows) withinBudget = false;
    }

    if (!withinBudget) allWithinBudget = false;

    results.push({
      file: item.file,
      exists: true,
      bytes,
      maxBytes: item.maxBytes,
      rows,
      maxRows: item.maxRows ?? null,
      withinBudget,
    });
  }

  const estimatedHotTokens = Math.ceil(totalBytes / 4);

  return {
    ok: true,
    meta: { allWithinBudget, totalBytes, estimatedHotTokens },
    data: { allWithinBudget, totalBytes, estimatedHotTokens, files: results },
  };
}
