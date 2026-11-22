# Plainsight: project status

_Last updated: 2026-11-22 by Claude. Single source of truth for resuming work without chat history._

## Project Overview

Plainsight (codename Rovo Shield) is a Forge app for Atlassian Codegeist 2026. It finds hidden instructions planted for AI
agents in Confluence pages, comments, attachments and Jira work items, shows the decoded hidden text, quarantines the
content, and gives agents a `check-content-safety` skill / MCP tools to call before reading content.
Submit by **19 Dec 2026** (hard deadline 22 Dec 2026, 12:00 PT). Category: Apps for Business Teams; bonuses: Marketplace, Agents, MCP.

The spec, work split and research live **outside this repo** in
`~/Work/code/codegeist/codegeist-solutions/Rovo Shield/` (`BUILD-PLAN.md`, `WORK-SPLIT.md`, `rovo-shield-research.md`).
Never copy them in. Section numbers (§) below refer to BUILD-PLAN.md.

Two agents: **Claude** (lead: spikes, engine core, Forge runtime, contracts, review/merge) on `main` here; **Codex**
(volume work: packs, corpus, decoders, file extractors, UI, seed, store CRUD, tooling, docs) in the worktree
`~/Work/code/plainsight-codex` on `codex/*` branches. Coordination: `docs/HANDOFF.md`.

**Current objective:** Phase 0 spikes can start: app registered, `forge lint` clean, dev site plainsight-dev.atlassian.net live (2026-11-22); Phase 1 engine core
is under way offline (D1, verdict, policy done).

## Research & Findings

- 2026-11-21 · Toolchain: Node 24.21, npm 11.19, Forge CLI 14.2.0 (15.1.0 available). `forge lint` fails with
  `UserNotFoundError` until `forge login` (VERIFY-LOG V-000).
- 2026-11-21 · `typescript-eslint@8.73` supports TypeScript `<6.1`, so TypeScript is pinned to 6.0.x (D-002).
- 2026-11-21 · §8.3 "strip all `\p{M}`" would delete Devanagari matras; skeleton strips marks only on Latin/Greek/Cyrillic/
  Armenian/Common bases and folds Latin diacritics, so Latin patterns are written accent-free (D-004).
- 2026-11-21 · A stealth edit that adds zero-width text inside a visible paragraph would not change `hiddenHash` unless
  invisible residue counts as hidden text (D-007).
- 2026-11-22 · `forge login` done (`forge whoami` OK). `forge lint` now fails only because the manifest app id is a placeholder
  (must be a v4 UUID from `forge register`) (VERIFY-LOG V-001).
- 2026-11-22 · Verdict monotonicity holds by construction: signals only turn on as findings are added and every §8.7 rule is a
  conjunction (D-013); fast-check runs 2,000–3,000 cases each for I-1/I-2/I-3.
- All decisions: `docs/DECISIONS.md`. Platform answers: `docs/VERIFY-LOG.md`. Rule-tuning history: `docs/FAILURES.md`.

## Task Tracker

**Step 1: scaffold and contracts (WORK-SPLIT §2)**
- [x] Repo `~/Work/code/plainsight`, `package.json` (htmlparser2, fflate, @forge/api; dev: yaml, vitest, fast-check, typescript 6.0, eslint, typescript-eslint, @types/node), `tsconfig.json`, `vitest.config.ts`, minimal `eslint.config.js`
- [x] `src/shared/types.ts` (§8.1 + D-003 additions), `brand.ts`, `hash.ts`
- [x] `src/engine/normalize.ts`: **fully implemented**, 24 tests incl. a fast-check property on index maps
- [x] `src/engine/detect/rule.ts`: detector interface, phrase-pack types + `validatePack`, `InstructionMatch`, builders
- [x] `src/engine/extract/types.ts` (FileExtractor, limits, `newSegment`, `assembleExtracted`); `storage-xhtml.ts` / `adf.ts` signatures
- [x] `manifest.yml` stub (lifecycle trigger only) + `src/forge/triggers/lifecycle.ts`
- [x] Docs from §6, `docs/HANDOFF.md`, this file
- [x] Commit, Codex worktree `../plainsight-codex` on `codex/a0-start`, `Scaffold ready` in HANDOFF.md

**Step 2: Phase 0 spikes (§19)**
- [!] S1 hidden signals survive storage/ADF (kill criterion): needs H-01, H-02 and editor-made pages
- [!] S2 triggers · S3 restrictions · S5 multi-product · S6 SQL/queue · S7 LLM · S8 rovo:mcp · S10 byline/globalSettings/UI Kit: need H-01, H-02
- [!] S4 Rovo reads hidden text: human (Rovo chat)
- [ ] S9 TWG (optional) · S11 LLM images (needs sample photos from the human)
- [x] VERIFY-LOG: one row per ⚠ item (V-001…V-130, 47 rows), grouped by spike (2026-11-22)
- [x] HUMAN-TODO: S1 editor click steps (H-10…H-16), S4 Rovo checks (H-20, H-21), paste fixture `test/fixtures/s1/paste-me.txt`
- [x] `forge register` + `forge lint` clean (2026-11-22, V-001)
- [ ] Hello-world deploy + install on plainsight-dev (unblocked 2026-11-22)

**Step 3: engine core (Phase 1)**
- [x] normalize.ts (24 tests)
- [x] D1 invisible Unicode (26 tests incl. I-13 benign cases at detector level) (D-012)
- [x] verdict.ts + policy.ts (28 tests; property tests I-1, I-2 at verdict level, I-3, I-11, I-14 at verdict level) (D-013, D-014)
- [ ] D2 hidden style + storage XHTML / ADF extractors (golden tests wait for S1 fixtures; logic can start now)
- [ ] D3 matcher + damping (needs Codex A2 packs; can start with a test pack)
- [ ] D8 provenance, safe-view, LLM port (prompt, fence, defang, grounding, votes) + I-4
- [ ] engine/index.ts pipeline (D5 re-run, size guard) → re-run I-2 / I-14 at pipeline level, I-13 across all detectors
- [ ] I-6 (policy-exec) and I-10 (allowlist) land with Phase 2 code

**Reviews:** [x] A1 tooling merged 2026-11-22 (77 tests).

**Steps 4–5:** not started.

## Implementation Details

```
manifest.yml                       stub: lifecycle trigger, storage:app, placeholder app id
src/shared/{types,brand,hash}.ts   contracts
src/engine/normalize.ts            buildViews(): display / machine / folded / skeleton + IndexMaps; toSkeleton()
src/engine/detect/rule.ts          Detector / DocumentDetector / DetectContext / PIPELINE_ORDER / packs / makeFinding
src/engine/detect/packs/confusables.ts   Appendix C seed (Codex owns from here)
src/engine/extract/types.ts        FileExtractor, DEFAULT_LIMITS, newSegment, assembleExtracted
src/engine/extract/{storage-xhtml,adf}.ts  signatures only (throw "not implemented")
src/engine/version.ts              ENGINE_VERSION = '0.1.0'
src/engine/detect/d1-invisible-unicode.ts  D1 (TAG_RUN, VS_RUN, ZW, ZW_BINARY, BIDI, FORMAT_OTHER, PUA)
src/engine/verdict.ts              decide(): findings + segments → Rationale (§8.7); HIDDEN_CHANNELS
src/engine/policy.ts               planActions(): rationale + mode + trust (+ previous state) → ActionPlan (§8.8)
test/engine/helpers.ts             shared detector-test helpers (seg, detectCtx, runOn, tags, vs, zwBinary)
.github/workflows/ci.yml, scripts/checks.mjs   Codex A1 (merged)
src/forge/triggers/lifecycle.ts    logs the event (migrations land in Phase 2)
test/engine/{normalize,rule}.test.ts, test/shared/hash.test.ts
```

Key logic: `normalize.ts` builds every view through an `Emitter` that records, per output UTF-16 unit, the source range
that produced it; maps compose (skeleton → machine → text) via `mapSpan`. Folding works per cluster (base + marks).

## Pending Work

1. Human: H-10…H-16 S1 editor pages in space S1TEST on plainsight-dev, then H-20/H-21 Rovo checks. H-03 second clean site still open.
2. Claude next: D2 + storage XHTML/ADF extractors (logic and unit tests now; golden tests after S1), then D3 matcher with a test pack,
   then safe-view, LLM port, pipeline.
3. Claude: once the dev site exists: `forge lint`, hello-world deploy, API-created S1 pages + read-back, spikes S2–S10.
4. Review Codex A2 / A4 branches as they appear under *Ready for review*; add the HOLDOUT.lock DECISIONS line when A4 freezes.

Open questions: Forge runtime `nodejs24.x` availability; everything marked ⚠ in the plan.

## Important Context

- Commands: `npm test`, `npm run typecheck`, `npm run lint` (all must be green before merge); `forge lint` after every
  manifest change (needs login).
- Never: `permissions.external.fetch`, working exploits (canaries only: `CANARY-PINEAPPLE-7`, `*.example.invalid`), AI
  attribution in commits, editing corpus labels to pass a test, tuning against holdout.
- Engine (`src/engine/**`) is pure TypeScript: no `@forge/*` imports (lint rule + I-8).
- Dev site URL: https://plainsight-dev.atlassian.net (free developer bundle: Confluence + Jira + JSM; Rovo on; org `7704e9e7-0f93-407a-b9a6-a241040986fc`; created 2026-11-22). App id: `ari:cloud:ecosystem::app/940c6d1a-28ef-4cbe-a5ff-06603fe6c2ff` (registered 2026-11-22, developer space "Vivek"; environments production / staging / development).

## Codex lane

_Codex edits only this section._

- 2026-11-21: A1 tooling implemented on `codex/a1-tooling`, based on `6d8fcda`, in `~/Work/code/plainsight-codex`; ready for Claude review; independent review finding fixed.
- Validation: `npm test` 77 passing (39 new), `npm run typecheck`, `npm run lint`, and standalone manifest/engine/dataset checks pass.
- CI includes all required gates. Full CI intentionally fails until A4 creates a frozen holdout and B5 implements `bench:holdout`; no benchmark result is claimed.
- Next action: start A2 phrase packs and A4 corpus on independent branches from latest main after Claude reviews A1.
- Claude request: approve the holdout serialization and record the initial freeze digest in DECISIONS when A4 lands.
