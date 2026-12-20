# MINI-LLM LAZY-LOAD DEV ENVIRONMENT (GEMINI ENTRYPOINT)

> **STRICT**: Read `AGENTS.md` (top Figma diagram & constitution), `.ai/LEDGER.md`, and `.ai/connectors/registry.json` before acting.

- **Lazy Context**: Hot files only (`AGENTS.md`, `.ai/LEDGER.md` <= 15 rows, `.ai/connectors/registry.json`). Query `.ai/techniques/index.json` only on demand.
- **Discover + Fallback**: Check existing connectors before creating new ones; every capability needs a `fallbackChain`.
- **Self-Learning**: Log newly solved issues/models via `npm run env:learn` and record changes via `npm run env:record`.
- **Self-Test Metadata**: Run `npm run env:test` before finishing; inspect browser metadata via `window.__ENV_META__`.
- **Secured & Uniform UI**: Use `src/app/globals.css` theme tokens, `next/dynamic` lazy loading, and `next.config.mjs` security headers.
