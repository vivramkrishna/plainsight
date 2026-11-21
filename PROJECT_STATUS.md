# Plainsight: project status

_Last updated: 2026-11-21 by Claude. Single source of truth for resuming work without chat history._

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

**Current objective:** Phase 0: spikes S1–S11 against the live platform (blocked on `forge login`, HUMAN-TODO H-01) while
starting Phase 1 engine core offline.

## Research & Findings

- 2026-11-21 · Toolchain: Node 24.21, npm 11.19, Forge CLI 14.2.0 (15.1.0 available). `forge lint` fails with
  `UserNotFoundError` until `forge login` (VERIFY-LOG V-000).
- 2026-11-21 · `typescript-eslint@8.73` supports TypeScript `<6.1`, so TypeScript is pinned to 6.0.x (D-002).
- 2026-11-21 · §8.3 "strip all `\p{M}`" would delete Devanagari matras; skeleton strips marks only on Latin/Greek/Cyrillic/
  Armenian/Common bases and folds Latin diacritics, so Latin patterns are written accent-free (D-004).
- 2026-11-21 · A stealth edit that adds zero-width text inside a visible paragraph would not change `hiddenHash` unless
  invisible residue counts as hidden text (D-007).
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
- [ ] VERIFY-LOG: one row per ⚠ item, grouped by spike
- [ ] HUMAN-TODO: S1 editor click steps

**Step 3: engine core (Phase 1)**: not started (normalize done early). Next: storage/ADF extractors, D1, D2, D3, D8, verdict, policy, safe-view, pipeline, LLM port, invariants I-1/2/3/4/6/10/11/13/14.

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
src/forge/triggers/lifecycle.ts    logs the event (migrations land in Phase 2)
test/engine/{normalize,rule}.test.ts, test/shared/hash.test.ts
```

Key logic: `normalize.ts` builds every view through an `Emitter` that records, per output UTF-16 unit, the source range
that produced it; maps compose (skeleton → machine → text) via `mapSpan`. Folding works per cluster (base + marks).

## Pending Work

1. Human: H-01 `forge login` + `forge register`, H-02 dev site with Confluence + Jira + Rovo (see `docs/HUMAN-TODO.md`).
2. Claude: VERIFY-LOG item list; S1 click steps in HUMAN-TODO; API-created S1 pages + read-back as soon as the CLI is logged in.
3. Claude: Phase 1 engine core, test first, while spikes are blocked (extractors wait for S1 fixtures for golden tests,
   but D1/D2 logic, verdict, policy, safe-view and the LLM port do not).
4. Review Codex Wave A branches as they appear under *Ready for review*.

Open questions: Forge runtime `nodejs24.x` availability; everything marked ⚠ in the plan.

## Important Context

- Commands: `npm test`, `npm run typecheck`, `npm run lint` (all must be green before merge); `forge lint` after every
  manifest change (needs login).
- Never: `permissions.external.fetch`, working exploits (canaries only: `CANARY-PINEAPPLE-7`, `*.example.invalid`), AI
  attribution in commits, editing corpus labels to pass a test, tuning against holdout.
- Engine (`src/engine/**`) is pure TypeScript: no `@forge/*` imports (lint rule + I-8).
- Dev site URL: _not yet created_. App id: _not yet registered_.

## Codex lane

_Codex edits only this section._

- 2026-11-21: A1 tooling implemented on `codex/a1-tooling`, based on `6d8fcda`, in `~/Work/code/plainsight-codex`; ready for Claude review; independent review finding fixed.
- Validation: `npm test` 77 passing (39 new), `npm run typecheck`, `npm run lint`, and standalone manifest/engine/dataset checks pass.
- CI includes all required gates. Full CI intentionally fails until A4 creates a frozen holdout and B5 implements `bench:holdout`; no benchmark result is claimed.
- Next action: start A2 phrase packs and A4 corpus on independent branches from latest main after Claude reviews A1.
- Claude request: approve the holdout serialization and record the initial freeze digest in DECISIONS when A4 lands.
