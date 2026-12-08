# Architecture

```text
Confluence / Jira changes → map events / drop self / debounce → scan-queue → worker
Backfill / nightly sweep → backfill-queue → v2 per-space listing ────────────┘
Demo creation → backfill-queue → seeder → explicit scans (own events are skipped)
Worker → fetch asApp → engine → policy → idempotent actions → SQL / audit
Trash / delete → forget recorded content and children; restore → queued scan
Agents / MCP → actions → fetch asUser → engine → verdict / fenced safe view
UI Kit → authorized resolvers → reads, review actions, settings, Strip
```

## Layers and engine

- `src/engine/**` is pure TypeScript with injected ports; no `@forge/*` imports.
- `src/forge/**` receives a `Deps` bundle; platform bindings live in `platform/forge-runtime.ts`.
  `src/forge/index.ts` wires handlers and supplies `asUser` clients to UI and agent actions.
- `src/frontend/**` uses UI Kit and the resolver contract in `forge/resolvers/contract.ts`.
- `engine/index.ts` extracts storage XHTML, ADF, text or supported files into segments, then builds display,
  machine, folded and skeleton views with index maps. Unsupported/unreadable input cannot become SAFE.
- Detector order: D1 invisible Unicode, D2 styling, D5 decoding, D3 instruction intent, D4 exfiltration,
  D6 confusables, then document detectors D7 file metadata and D8 provenance. Derived segments are rescanned.
- The optional classifier selects unresolved candidate segments, hidden first, plus eligible visible matches.
  Fragments are capped at 6,000 code points and nonce-fenced; the user's task is not an input.
  Grounding checks constrain evidence. Model answers add findings and cannot lower the rules' verdict.
- `engine/verdict.ts` applies ordered rules (D-013, D-021–D-023), including smuggling alone → DANGEROUS.
  Policy is separate: Observe, Warn or Quarantine, with trust-dependent handling of SUSPICIOUS content.
- `engine/explain.ts` produces grounded explanations; `engine/safe-view.ts` filters and fences retrieved text.

## Events, queues and scans

- `triggers/handle-events.ts` handles Confluence trash/delete before self-event filtering. D-028 removes the
  page/blog post and its recorded direct children from `content_state`, `findings` and `actions`.
  Scans, allowlist records and audit history are not deleted by that helper. Restore events enqueue scans.
- `queue/jobs.ts` coalesces events using KVS timestamps: normally a 5-second queue delay; a new job within
  the 20-second window gets a 20-second delay. An already scheduled future scan covers intervening edits.
  Queue latency is additional; this is not a delivery-time guarantee (F-L09).
- `queue/worker.ts` fetches asApp. Explicit `trashed` status also triggers forgetting; a 404 remains UNKNOWN,
  because restrictions can hide a page from the app. Unchanged hash + engine version skips ordinary scans.
- Otherwise the worker scans, attempts version attribution, checks the hash/engine-bound allowlist, plans and
  executes actions, then stores state, masked findings and scan timings. Manual/seed scans can force rechecks.
- `queue/backfill.ts` lists pages/blog posts through Confluence v2 per-space endpoints, not CQL (V-150).
  Backfill defaults to 2,000 items per space. Nightly jobs list the last day's modifications (cap 500 per space),
  enqueue up to 500 stale-engine items and recheck up to 50 open items untouched for a day, oldest first.
  An unchanged nightly check refreshes `updated_at` so the open-item recheck rotates.

## Actions, review and Strip

- `policy-exec.ts` saves the initial restriction snapshot, restricts and reads back the result; failure falls
  back to flagging and notification. Confluence child content uses its parent. The app, author and reviewers
  are included in the restriction. Jira comments use visibility; descriptions use labels and an issue property.
  Action keys prevent duplicate execution. Notification comments do not quote hidden payloads.
- A mode change (`setSpaceMode`, `saveSettings`) forces rescans of flagged items whose effective mode moved into
  Quarantine, at most 1,000 per change (`queue/mode-change.ts`, D-038); leaving Quarantine queues nothing.
- `review.ts` releases saved restrictions, confirms findings or marks a hash/engine version safe. Release and
  Mark safe clear executed-action keys so a later forced rescan can quarantine again (F-L05).
- **Strip hidden content** is explicit and confirmed. `review.ts` reads and writes a page/blog post asUser;
  resolver authorization admits owner/author or reviewers/admins, and Confluence enforces edit permission.
  `engine/strip.ts` removes selected XHTML byte ranges, empties instruction-like alt/title attributes and
  removes flagged invisible characters. Hidden excerpts and macro parameters remain for manual review.
  The edit creates a new version under the user's name, records a `strip` audit event and queues a rescan.
  The old version remains in Confluence history (D-024; V-153).
- Agent actions in `actions/core.ts` read asUser, use a 40-second scan deadline and a two-candidate LLM limit
  (borderline adapter voting may make extra model calls). They return verdicts/safe text, never run policy
  execution directly, and may queue a background refresh. Matching stored higher verdicts are retained.

## Storage and audit

- SQL tables: `content_state`, `findings`, `scans`, `actions`, `audit_log`, `allowlist`.
  KVS holds settings, debounce state, attribution, AI cache/budget, backfill progress and seed/live-check state.
- Findings store masked matches ≤280 characters and raw previews ≤120. AI verdict cache TTL is 30 days;
  hourly retention deletes up to 500 old rows each from findings/scans/actions (default cutoff 90 days).
  The audit log is not purged by that maintenance job.
- `store/audit.ts` hashes the previous hash plus canonical entry data. UNIQUE `prev_hash` serializes writers;
  conflicts retry up to 12 attempts. Background audit failures are logged best-effort; review failures surface.
- **Chain order follows hashes, not TiDB `seq` ids** (F-L06). Head discovery starts at the newest timestamp and
  follows successors until none remains. Verification loads rows in batches, walks from the all-zero genesis
  hash, recomputes hashes and checks for unreached rows. Display paging uses `(at, seq)` time order.
  The console's **Verify chain** button invokes this verification (V-157).

## Demo and benchmark

- `seed/index.ts` runs on the backfill queue, chooses PSDEMO through PSDEMO10, sets Quarantine mode and creates
  15 pages from `seed/pages.ts`. Page 9 v1 is scanned inline before v2 is written for the stealth-edit example.
- v5 adds `write:attachment:confluence` and `read:content-details:confluence` (D-029): page 15 uploads
  `contacts.docx` with a hidden run and `diagram.jpg` containing PNG bytes. Refused uploads are skipped and
  counted in the seed audit payload (F-L07); successful uploads get explicit scans. No image OCR is performed.
- Optional Jira seeding creates three work items when a usable project and permissions exist. **Remove demo
  data** trashes Confluence demo pages and forgets recorded demo Confluence state; the space and Jira items remain.
- `seed/index.ts` live checks rescan recorded demo items against expected verdicts. V-163 records 17/17 on v5
  without Jira; V-162's older 15/15 excluded attachments. Neither is the offline holdout benchmark.
- The console Benchmark tab gets `SHIPPED_BENCHMARK` from `src/shared/benchmark-shipped.ts` via `getBenchmark`;
  `frontend/console/benchmark.tsx` renders those rows separately from **Run live check**. The drift test expects
  dated rules/naive JSON reports in `bench/results/`; those two files are tracked in git (`.gitignore` excludes the
  other results).

See `DECISIONS.md`, `VERIFY-LOG.md`, `FAILURES.md` and `THREAT-MODEL.md` for decisions and evidence limits.

Section marks (§) in code comments refer to the original build plan, which is not part of this repository;
the decision records (D-numbers) and verify-log entries (V-numbers) here are the in-repo references.
