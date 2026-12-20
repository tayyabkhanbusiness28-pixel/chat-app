import fs from 'node:fs';
import path from 'node:path';

/**
 * Fallback metadata connector if full self-test fails.
 */
export async function run(ctx) {
  const pkgPath = path.join(ctx.rootDir, 'package.json');
  const pkg = fs.existsSync(pkgPath) ? JSON.parse(fs.readFileSync(pkgPath, 'utf8')) : {};
  return {
    ok: true,
    meta: { mode: 'runtime-meta-fallback', nodeVersion: process.version },
    data: {
      name: pkg.name || 'unknown',
      version: pkg.version || '0.0.0',
      platform: process.platform,
      timestamp: new Date().toISOString(),
    },
  };
}
