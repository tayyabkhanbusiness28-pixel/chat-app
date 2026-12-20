# MINI-LLM LAZY-LOAD DEV ENVIRONMENT (COPILOT ENTRYPOINT)

Follow the strict constitution at the top of `AGENTS.md` and read `.ai/LEDGER.md` + `.ai/connectors/registry.json` first:

1. **Lazy-Load & Token Economy**: Read hot context only (`AGENTS.md`, `.ai/LEDGER.md`, `.ai/connectors/registry.json`). Never bulk-read `.ai/ledger-archive/`.
2. **Connector Discovery & Fallbacks**: Check `.ai/connectors/registry.json` before adding new tools; always define a `fallbackChain`.
3. **Self-Learning**: Record every resolved issue or new model technique with `npm run env:learn`.
4. **Git Ledger & Self-Test**: Verify with `npm run env:test` and record changes with `npm run env:record -- --summary "..."`.
5. **Security & Uniform Theme**: Preserve `next.config.mjs` security headers, `next/dynamic` lazy UI, and `src/app/globals.css` theme tokens.
