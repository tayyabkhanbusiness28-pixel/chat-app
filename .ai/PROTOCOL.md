# Mini-LLM Dev Environment Protocol (Lazy-Load Reference)

> Read only when extending connectors, ledger automation, or AI visibility rules.

## 1. Architecture Principles
- **Hot vs Cold Memory**:
  - **Hot Context** (read at task start): `AGENTS.md` (< 8 KB), `.ai/LEDGER.md` (<= 15 entries), `.ai/connectors/registry.json`.
  - **Cold Memory** (read only by tag/query): `.ai/techniques/index.json`, `.ai/ledger-archive/*.jsonl`, `.ai/PROTOCOL.md`.
- **Zero-Bloat Guarantee**:
  - `.ai/LEDGER.md` automatically rotates entries beyond 15 rows into `.ai/ledger-archive/YYYY-MM.jsonl`.
  - Connectors are dynamically imported (`import(...)`) only when their capability is invoked.

## 2. Connector & Fallback Contract
Every connector implements a lightweight module returning `{ ok, connectorId, usedFallback, meta, data }`:
1. Look up capability in `.ai/connectors/registry.json`.
2. Try `primary` connector via lazy `import()`.
3. On error or unavailable runtime, automatically walk `fallbackChain` until one succeeds.
4. Emit compact structured metadata (never secrets or raw dumps).

## 3. Self-Learning Loop ("Grow Intelligent")
Whenever an issue is resolved or a new model/feature is built:
1. Run `npm run env:learn -- --id <slug> --title "<short>" --tags "t1,t2" --technique "<reusable rule>" --connector "<connector-id>"`.
2. If a new connector was created or a fallback discovered, register it in `.ai/connectors/registry.json`.
3. Run `npm run env:test` to verify token budgets, security hygiene, and connector health.
4. Commit with git; `pre-commit` verifies hygiene & budgets, and `npm run env:record -- --summary "<change>"` (or `post-commit`) updates `.ai/LEDGER.md`.
