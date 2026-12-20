import { execFileSync } from 'node:child_process';

function git(args, cwd) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

/**
 * Primary git metadata connector.
 */
export async function run(ctx) {
  const cwd = ctx.rootDir;
  const branch = git(['rev-parse', '--abbrev-ref', 'HEAD'], cwd);
  const head = git(['rev-parse', '--short', 'HEAD'], cwd);
  const statusRaw = git(['status', '--porcelain'], cwd);
  const dirtyFiles = statusRaw ? statusRaw.split(/\r?\n/).filter(Boolean).length : 0;
  const hooksPath = (() => {
    try {
      return git(['config', '--get', 'core.hooksPath'], cwd);
    } catch {
      return 'default (.git/hooks)';
    }
  })();
  const recentRaw = git(['log', '-n', '5', '--pretty=format:%h|%cs|%s'], cwd);
  const recentCommits = recentRaw
    ? recentRaw.split(/\r?\n/).map((line) => {
        const [sha, date, ...msgParts] = line.split('|');
        return { sha, date, subject: msgParts.join('|') };
      })
    : [];

  return {
    ok: true,
    meta: { source: 'git-cli', hooksPath },
    data: {
      branch,
      head,
      dirtyFiles,
      hooksPath,
      recentCommits,
    },
  };
}
