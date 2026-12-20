import fs from 'node:fs';
import path from 'node:path';

const UNSAFE_PATTERNS = [
  { name: 'eval', regex: /\beval\s*\(/ },
  { name: 'new-function', regex: /\bnew\s+Function\s*\(/ },
  { name: 'dangerouslySetInnerHTML', regex: /dangerouslySetInnerHTML/ },
  { name: 'private-key-literal', regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/ },
];

const REQUIRED_HEADERS = [
  'Content-Security-Policy',
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
];

function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === '.next' || entry.name === '.git') continue;
      walkFiles(full, out);
    } else if (/\.(js|jsx|mjs|ts|tsx)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

/**
 * Audits security headers, .gitignore secret coverage, and unsafe code patterns.
 */
export async function run(ctx) {
  const findings = [];

  const nextConfigPath = path.join(ctx.rootDir, 'next.config.mjs');
  const nextConfig = fs.existsSync(nextConfigPath) ? fs.readFileSync(nextConfigPath, 'utf8') : '';
  const hasPoweredByDisabled = /poweredByHeader\s*:\s*false/.test(nextConfig);
  const missingHeaders = REQUIRED_HEADERS.filter((h) => !nextConfig.includes(h));

  if (!hasPoweredByDisabled) findings.push('next.config.mjs should set poweredByHeader: false');
  for (const h of missingHeaders) findings.push(`Missing security header in next.config.mjs: ${h}`);

  const gitignorePath = path.join(ctx.rootDir, '.gitignore');
  const gitignore = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, 'utf8') : '';
  const ignoresEnv = /^\.env\*/m.test(gitignore) || /^\.env$/m.test(gitignore);
  if (!ignoresEnv) findings.push('.gitignore does not ignore .env* files');

  const srcFiles = walkFiles(path.join(ctx.rootDir, 'src'));
  for (const file of srcFiles) {
    const text = fs.readFileSync(file, 'utf8');
    for (const pat of UNSAFE_PATTERNS) {
      if (pat.regex.test(text)) {
        findings.push(`Unsafe pattern "${pat.name}" in ${path.relative(ctx.rootDir, file)}`);
      }
    }
  }

  return {
    ok: true,
    meta: { secure: findings.length === 0, findingCount: findings.length },
    data: {
      secure: findings.length === 0,
      hasPoweredByDisabled,
      missingHeaders,
      ignoresEnv,
      scannedSourceFiles: srcFiles.length,
      findings,
    },
  };
}
