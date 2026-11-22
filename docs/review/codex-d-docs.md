# Task B review — codex/d-docs

2026-11-22. Rebased on main (`1314ff86a90e681aeb073cee092306c2212c5213`) before edits. Work remains on this branch; no merge, push, deployment or external publication.

## Completed scope and commits

1. `b5f1a0e` — Reviewed README.md, docs/JUDGES.md, docs/PRIVACY.md, external/skill.md and external/claude-code/settings.example.json against local code. Fixed the site-selection breadcrumb, located Rescan now in the byline, documented missing safeContent on UNKNOWN, and named the actual action inputs in hook guidance. PRIVACY.md needed no path/command/module correction and remains unchanged. Existing product claims and numbers were preserved for lead review.
2. `809d89e` — Added docs/MANUAL-TESTS.md: 43 numbered rows with blank Result cells, covering all 15 page titles, both attachments, three Jira items, console actions, Guard/second-agent/MCP/hook checks, permission fallback and clean installs. Expected levels come from source, not an outdated spec table. No live test is represented as passed.
3. `4eb15a4` — Added docs/submission/DEVPOST.md, VIDEO-SCRIPT.md and MARKETPLACE.md. Theme sentence is first; Explanation lists all 34 manifest module instances and purposes plus a manifest excerpt. Includes Marketplace/Agents/MCP bonus drafts and a 170-second recording plan. Benchmark numbers and missing release evidence remain {{TBD}}.
4. `7dde53b` — Copy-only pass across 15 frontend files: byline/index.tsx; console/{audit,benchmark,help,overview,queue,settings,spaces}.tsx; issue-context/index.tsx; shared/{components,inspect-panel,review-buttons,strip-button}.tsx; shared/format.ts; space-settings/index.tsx. Added recovery instructions, corrected demo and live-check wording, clarified saved restrictions and Jira cleanup. Preserved canonical verdict labels and all component structure, calls, conditionals and layout. Updated test/frontend/format.test.ts assertions first.

This review file is the final documentation commit. No dependencies, contracts, engine behavior, seed data, holdout files or benchmark numbers changed.

## Spec and verification

Read BUILD-PLAN §11.6, §15, §17.1, §18.4 and §21, plus D-013 verdict rules and D-015 lock serialization. Read handoff from main and PROJECT_STATUS.md top half. No spec folder content files were copied into this repository; submission prose and checklists were authored for the requested artifacts.

- Baseline `npm test`: **625 passed, 27 failed, 652 total**; 24 test files passed, one failed (test/tooling/checks.test.ts).
- Copy test-first run `npm test -- test/frontend`: **3 passed, 1 failed** before editing strings (expected new fallback guidance absent).
- After copy edits, `npm test -- test/frontend`: **4 passed**, two files.
- Final `npm test`: **625 passed, 27 failed, 652 total**, same tooling failures as baseline. **The required all-green suite is not achieved in this environment.**
- `npm run typecheck`: passed. `npm run lint`: passed. `git diff --check`: passed.
- TypeScript AST comparison against the pre-copy commit, ignoring text literal values: all 15 changed frontend files preserve syntax structure, identifiers and numeric literals. Hook JSON parses. Manifest-to-draft check found all 34 module instances.
- Tooling failures involve `spawnSync git EPERM` and empty captured stderr for spawned checker scripts. A minimal Node `spawnSync('git', ['--version'])` reproduces EPERM outside Vitest (even while returning version output). No test was weakened and no sandbox restriction was bypassed. Logs for this run: /tmp/plainsight-b-baseline.log and /tmp/plainsight-b-final-tests.log; these are local, uncommitted diagnostics.

## Cautious choices, doubts and skipped work

- **Page 15 differs from §15:** the parent Partner contacts is SAFE, contacts.docx is DANGEROUS, diagram.jpg is UNKNOWN. The checklist follows seed code; the disguised image must not be marked Safe. Page 4 seed expectation is DANGEROUS with AI; rules-only SUSPICIOUS needs a separately labelled run.
- **Existing claim discrepancy:** README says Plainsight never edits page content, but src/forge/review.ts now implements user-authorized stripHidden. Per instruction not to change product claims, left README unchanged and flag this for Claude's correction.
- **Privacy needs release review:** “never stores page or comment bodies” must be read alongside retained evidence spans; the LLM KVS cache stores verdict evidence without an explicit TTL in llm-forge.ts. The uninstall-deletion/platform statement cannot be established from this code. No privacy claim was rewritten or externally verified in this pass.
- **Release then rescan:** JUDGES still promises re-quarantine. Action idempotency for an unchanged version may prevent that; live test must verify it. Existing product claim left intact; checklist records the uncertainty instead of assuming success.
- **Demo removal:** removeDemo trashes page records and clears seed state; it does not delete Jira work items. UI and checklist explicitly call this out. Current Overview does not provide the spec's Jira project picker; seeding falls back to the first software project. Scan existing content is shown only inside the first-run panel, so later tests use Spaces.
- **Server-owned copy:** frontend LEVEL_LABEL is canonical, but VerdictHeader renders server-provided headlines/details. handlers.ts still returns “Not scanned yet” and a fixed scan-time estimate, and stored explanations may have other headlines. Changing these or replacing their rendering would exceed frontend-string-only scope; record for Claude. Generic loading labels and compact table headings were kept brief; findings, location and action detail are supplied by existing server data.
- **Live and external evidence:** no site/browser interaction, install, Rovo/Studio/MCP connection, hook execution, live AI call, video recording or Marketplace submission occurred. Menu wording outside the app and discovered MCP tool prefixes need live verification. Existing research/product claims were not treated as new verified facts. Video avoids asserting an unobserved canary success or fabricated human attribution.
- **Holdout:** no benchmark execution or lock changes; no holdout inspection/tuning. Draft placeholders are intentional, not benchmark claims. No extra features or unrelated tooling fixes.
- **Workflow conflict:** the earlier global instruction asks to update PROJECT_STATUS.md, but this task explicitly forbids edits outside its file list. Chose the narrower, later scope restriction; exact current state and next action are recorded here instead. No extra plan/design files, skill scripts, dependencies or subagents were used.

## Current state and recommended next action

All four requested editing steps are committed separately, with this review as a fifth commit. Automated frontend checks, typecheck and lint pass; the full-suite gate remains blocked by the pre-existing process-spawning failures. Manual results and release evidence remain blank/pending.

**Next action:** Claude should rerun `npm test` in the normal development environment to clear the full-suite gate, then review the listed claim discrepancies before live checklist execution and merge.
