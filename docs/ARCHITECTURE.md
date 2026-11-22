# Architecture

```
Confluence / Jira events ──▶ triggers (map, drop self, 20 s debounce) ──▶ scan-queue ──▶ worker
nightly sweep / backfill ──▶ backfill-queue (CQL pages, seeder) ─────────────┘              │
                                                                                            ▼
            fetch asApp (adapters) ─▶ ENGINE (pure TS) ─▶ policy ─▶ policy-exec (idempotent) ─▶ Forge SQL + audit
                                         │
Rovo agents / MCP clients ─▶ actions ─▶ fetch asUser ─▶ ENGINE ─▶ compact JSON (never act)
UI Kit (byline, inspect, console, space settings, Jira panel) ─▶ resolvers (authz) ─▶ store / ENGINE
```

## Layers

| Layer | Where | Rule |
|---|---|---|
| Engine | `src/engine/**` | Pure TypeScript, no `@forge/*` (lint + `check:engine`, I-8). `scan(raw, ctx, deps)` is deterministic for the same input, context and LLM answers (I-14). |
| Forge logic | `src/forge/**` | Every function takes a `Deps` bundle of ports (`platform/ports.ts`), so it runs on in-memory fakes in tests (`test/forge/fakes.ts`). |
| Forge bindings | `src/forge/platform/forge-runtime.ts`, `src/forge/index.ts` | The only code that touches `@forge/kvs`, `@forge/sql`, `@forge/events`, `@forge/llm`, `@forge/resolver`. Handlers are thin. |
| UI | `src/frontend/**` | UI Kit (`@forge/react`); calls only the resolvers in `resolvers/contract.ts`. |

## Engine pipeline (`engine/index.ts`)

1. **Extract** by format (storage XHTML, ADF, plain text, files) into segments, each with a channel (visible, hidden-style,
   editor-only, metadata, …), a path, context (code, quote, table, link) and style. Size caps make content UNKNOWN, never SAFE.
2. **Normalize** each segment into four views with index maps back to the text: `display`, `machine`, `folded`, `skeleton`.
3. **Detect** in `PIPELINE_ORDER` (D1 invisible Unicode, D2 hidden style, D5 encoded, D3 instruction phrases, D4 exfil
   sinks, D6 homoglyphs, then document detectors D7 files and D8 provenance). Decoders append derived segments that D3/D4/D6
   re-scan; D3's matches are shared with D4/D6 through the context.
4. **LLM** (optional) classifies candidate spans only: hidden segments without a rule hit, weak visible matches. Blind, fenced,
   grounded, cached, budgeted; it can only add findings.
5. **Verdict** (`verdict.ts`): ordered rules over signals (§8.7 + D-013, D-021–D-023) → level, reasons, key findings.
6. **Explain** (`explain.ts`): templates from the rationale; every quote and number is grounded (I-5).

## Forge layer

- **Worker** (`queue/worker.ts`): fetch asApp → skip if hash + engine unchanged → scan → version attribution → allowlist →
  `planActions` → `executePlan` → persist state, findings (capped, secret-masked), scan timings → audit.
- **Policy execution** (`policy-exec.ts`): restriction snapshot before the first restrict, read-back, fallback to label on
  failure; labels; one notify comment per content hash; Jira comment visibility and the `plainsight.verdict` issue property.
  Every action has an idempotency key in the `actions` table.
- **Review** (`review.ts`): release restores the exact snapshot; confirm; mark safe binds to the content hash.
- **Agents** (`actions/core.ts`): target resolution (id → URL → key → viewing context), asUser read, inline scan with a 40 s
  deadline and ≤ 2 LLM calls, max(stored, inline) level, enqueue a background refresh when stale.
- **Storage**: Forge SQL tables `content_state`, `findings`, `scans`, `actions`, `audit_log` (hash chain), `allowlist`
  (`store/migrations.ts`); KVS for settings, debounce, LLM cache and budget, backfill progress, seed state.
- **Seeder** (`seed/*`): runs on the backfill queue; creates PSDEMO and pages 1–14, Quarantine mode, page 9 stealth edit.

## Decisions

See `DECISIONS.md` (D-001…), platform answers in `VERIFY-LOG.md`, and the threat model in `THREAT-MODEL.md`.
