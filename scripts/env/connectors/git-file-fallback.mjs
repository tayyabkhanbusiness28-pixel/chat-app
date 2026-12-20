import fs from 'node:fs';
import path from 'node:path';

/**
 * Filesystem fallback when git CLI is unavailable.
 */
export async function run(ctx) {
  const gitHeadPath = path.join(ctx.rootDir, '.git', 'HEAD');
  if (!fs.existsSync(gitHeadPath)) {
    return { ok: false, reason: 'no-.git-directory' };
  }

  const headContent = fs.readFileSync(gitHeadPath, 'utf8').trim();
  let branch = 'detached';
  let head = headContent.slice(0, 7);

  if (headContent.startsWith('ref: ')) {
    const refRel = headContent.slice(5).trim();
    branch = refRel.split('/').pop() || 'unknown';
    const refPath = path.join(ctx.rootDir, '.git', ...refRel.split('/'));
    if (fs.existsSync(refPath)) {
      head = fs.readFileSync(refPath, 'utf8').trim().slice(0, 7);
    }
  }

  return {
    ok: true,
    meta: { source: 'git-head-file-fallback' },
    data: { branch, head, dirtyFiles: null, hooksPath: 'unknown', recentCommits: [] },
  };
}
