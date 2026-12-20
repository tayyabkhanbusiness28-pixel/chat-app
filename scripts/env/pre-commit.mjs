import { resolveCapability, ROOT_DIR } from './connector-engine.mjs';

async function main() {
  const [tokenRes, secRes, aiRes] = await Promise.all([
    resolveCapability('token-economy', { rootDir: ROOT_DIR }),
    resolveCapability('security-audit', { rootDir: ROOT_DIR }),
    resolveCapability('ai-visibility', { rootDir: ROOT_DIR }),
  ]);

  const errors = [];
  if (!tokenRes.data?.allWithinBudget) {
    errors.push('Token budget exceeded in hot AI files. Rotate .ai/LEDGER.md or trim AGENTS.md.');
  }
  if (!secRes.data?.secure) {
    errors.push(`Security audit findings: ${(secRes.data?.findings || []).join('; ')}`);
  }
  if (!aiRes.data?.allSynced) {
    errors.push('AI visibility entrypoints out of sync.');
  }

  if (errors.length > 0) {
    console.error('[mini-llm pre-commit] BLOCKED:');
    for (const err of errors) console.error(` - ${err}`);
    process.exit(1);
  }

  console.log(
    `[mini-llm pre-commit] OK (hotTokens~${tokenRes.data?.estimatedHotTokens}, security=clean, aiEntrypoints=synced)`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
