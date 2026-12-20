import fs from 'node:fs';
import path from 'node:path';

const ENTRYPOINTS = [
  { file: 'AGENTS.md', requiredMarkers: ['MINI-LLM LAZY-LOAD DEV ENVIRONMENT', 'BEGIN:nextjs-agent-rules'] },
  { file: 'CLAUDE.md', requiredMarkers: ['AGENTS.md', '.ai/LEDGER.md'] },
  { file: '.cursorrules', requiredMarkers: ['AGENTS.md', '.ai/LEDGER.md'] },
  { file: '.github/copilot-instructions.md', requiredMarkers: ['AGENTS.md', '.ai/LEDGER.md'] },
  { file: '.gemini/GEMINI.md', requiredMarkers: ['AGENTS.md', '.ai/LEDGER.md'] },
];

/**
 * Verifies universal AI tool visibility entrypoints exist and stay aligned.
 */
export async function run(ctx) {
  const status = ENTRYPOINTS.map((ep) => {
    const abs = path.join(ctx.rootDir, ep.file);
    if (!fs.existsSync(abs)) {
      return { file: ep.file, present: false, synced: false, missingMarkers: ep.requiredMarkers };
    }
    const content = fs.readFileSync(abs, 'utf8');
    const missingMarkers = ep.requiredMarkers.filter((m) => !content.includes(m));
    return {
      file: ep.file,
      present: true,
      synced: missingMarkers.length === 0,
      missingMarkers,
    };
  });

  const allSynced = status.every((s) => s.present && s.synced);

  return {
    ok: true,
    meta: { allSynced, count: status.length },
    data: { allSynced, entrypoints: status },
  };
}
