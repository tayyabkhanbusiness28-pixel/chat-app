# MINI-LLM LAZY-LOAD DEV ENVIRONMENT — STRICT AI CONSTITUTION

> **EVERY AI TOOL MUST READ THIS TOP BLOCK FIRST.** Do NOT ask the user to repeat these rules.
> Mode: **Lazy-Load | Token-Economical | Self-Healing Fallback Connectors | Git-Ledgered | Secured**

## 1. Figma Art & System Architecture Blueprint

```text
+========================================================================================+
|  [FIGMA FRAME: MINI-LLM DEV COCKPIT]          Theme: Indigo #6366F1 | Cyan #06B6D4     |
|  Canvas: #0B0F17 (Dark) / #F8FAFC (Light)     Status: OK #10B981 | Fallback #F59E0B    |
+========================================================================================+
|                                                                                        |
|   +-----------------------+      lazy 1-line      +--------------------------------+   |
|   |  AI ENTRYPOINT LAYER  | --------------------> |     HOT CONTEXT (Token Cap)    |   |
|   |  AGENTS / CLAUDE /    |   read index first,   |  - AGENTS.md     (< 8 KB)      |   |
|   |  CURSOR / COPILOT /   |   never dump cold     |  - .ai/LEDGER.md (<= 15 rows)  |   |
|   |  GEMINI               |   history!            |  - .ai/connectors/registry.json|   |
|   +-----------------------+                       +--------------------------------+   |
|               |                                                   |                    |
|               v  discover or learn                                v  rotate > 15 rows  |
|   +---------------------------------------+       +--------------------------------+   |
|   |   CONNECTOR & FALLBACK ENGINE         |       |   COLD MEMORY (On-Demand RAG)  |   |
|   |   resolve(capability) ->              |       |  - .ai/ledger-archive/*.jsonl  |   |
|   |     [Primary] --fail--> [Fallback]    |       |  - .ai/techniques/index.json   |   |
|   |     --fail--> [Local Noop/Safe Mode]  |       |  - .ai/PROTOCOL.md             |   |
|   +---------------------------------------+       +--------------------------------+   |
|        |                  |                 |                                          |
|        v                  v                 v                                          |
|  [CLI Self-Test]   [Browser Console]   [Git Connector]                                 |
|  npm run env:test  window.__ENV_META__ pre-commit / post-commit                        |
+========================================================================================+
```

```mermaid
flowchart LR
  AI["Any AI Tool"] -->|"1. Read Hot Context"| Hot[".ai/LEDGER.md + registry.json"]
  Hot -->|"2. Discover Connector"| Engine["Connector Engine"]
  Engine -->|"Primary OK"| Run["Execute Capability"]
  Engine -->|"Primary Fails"| FB["Auto Fallback Connector"]
  FB -->|"Safe Result"| Run
  Run -->|"3. Self-Test Metadata"| Test["CLI / Console / API Meta"]
  Test -->|"4. Issue Resolved / New Model"| Learn["env:learn + env:ledger"]
  Learn -->|"Rotate >15 to Archive"| Cold[".ai/ledger-archive/"]
```

## 2. Uniform Color Theme Tokens (Source: `src/app/globals.css`)

| Token | Dark Hex | Light Hex | Role |
| :--- | :--- | :--- | :--- |
| `--surface-0` | `#0B0F17` | `#F8FAFC` | App canvas background |
| `--surface-1` | `#111827` | `#FFFFFF` | Card & Figma node surface |
| `--surface-2` | `#1A2234` | `#F1F5F9` | Console & elevated panel |
| `--border-subtle` | `#263248` | `#CBD5E1` | Hairline frame borders |
| `--accent-primary` | `#6366F1` | `#4F46E5` | Primary AI / Connector accent |
| `--accent-secondary` | `#06B6D4` | `#0891B2` | Lazy-load & telemetry accent |
| `--status-ok` | `#10B981` | `#059669` | Healthy / Verified |
| `--status-warn` | `#F59E0B` | `#D97706` | Fallback active |
| `--status-err` | `#EF4444` | `#DC2626` | Error / Blocked |

## 3. Strict Operating Laws (Non-Negotiable)

1. **Lazy Context First (Token Economy)**: Read ONLY `AGENTS.md`, `.ai/LEDGER.md`, and `.ai/connectors/registry.json` at session start. NEVER bulk-read `.ai/ledger-archive/` or full source files unless directly needed.
2. **Discover Before Building + Fallback Always**: Before implementing any integration/tool, inspect `.ai/connectors/registry.json`. Reuse existing connectors or add a new lazy-loaded connector with an explicit `fallbackChain` (`primary -> secondary -> safe-noop`).
3. **Grow Intelligent on Every Fix or New Model**: Whenever you resolve an issue, discover a quirk, or integrate a new model/feature, record the reusable technique via `npm run env:learn -- --id "..." --title "..." --tags "..." --technique "..." --connector "..."` (or update `.ai/techniques/index.json`).
4. **Record Every Change in the Rolling Ledger + Git**: Run `npm run env:record -- --summary "..."` (or commit via git hooks) so `.ai/LEDGER.md` stays <= 15 hot entries and auto-rotates older rows to `.ai/ledger-archive/`.
5. **Self-Test via Metadata Connectors Before Finishing**: Run `npm run env:test` (CLI JSON metadata) and verify browser console metadata (`window.__ENV_META__`) / Next.js build when app code changes.
6. **Security & Uniform UI**: Never commit secrets or `.env*`, keep strict security headers in `next.config.mjs`, use `next/dynamic` for heavy client UI, and use only CSS theme tokens from `src/app/globals.css`.

## 4. Lazy-Load Map (Read Only On Demand)

- Recent Changes (Hot <= 15): `.ai/LEDGER.md`
- Connector Registry & Fallbacks: `.ai/connectors/registry.json`
- Learned Techniques Index: `.ai/techniques/index.json`
- Full Protocol (only when extending infra): `.ai/PROTOCOL.md`
- CLI & Self-Test Engine: `scripts/env/cli.mjs` (`npm run env:test`, `env:meta`, `env:learn`, `env:record`, `env:sync-ai`)

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
