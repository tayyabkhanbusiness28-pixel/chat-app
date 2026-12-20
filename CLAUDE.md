# MINI-LLM LAZY-LOAD DEV ENVIRONMENT (CLAUDE ENTRYPOINT)

> **STRICT**: Follow `AGENTS.md` (top diagram & constitution) without asking the user to repeat rules.
> **Mode**: Lazy-Load | Token-Economical | Fallback Connectors | Git-Ledgered | Secured

- **Hot Context Only (Read First)**: `AGENTS.md`, `.ai/LEDGER.md` (<= 15 recent changes), `.ai/connectors/registry.json`.
- **Discover & Fallback**: Reuse or extend connectors in `.ai/connectors/registry.json` with an explicit `fallbackChain`.
- **Grow Intelligent**: On every resolved bug or new model, run `npm run env:learn -- --id "..." --title "..." --tags "..." --technique "..." --connector "..."`.
- **Record & Self-Test**: Run `npm run env:test` (CLI metadata) and `npm run env:record -- --summary "..."` (rotates >15 rows to `.ai/ledger-archive/`).
- **UI & Security**: Keep Next.js security headers, `next/dynamic` lazy loading, and uniform color tokens from `src/app/globals.css`.
