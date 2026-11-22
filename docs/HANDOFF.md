# Handoff: Claude ⇄ Codex

Protocol (WORK-SPLIT §1–§2): Codex works in `~/Work/code/plainsight-codex` on `codex/<wave><n>-<topic>` branches cut from the
latest `main`, never merges into `main`, and never edits Claude's contract files. Claude reviews and merges.
Newest entries at the top of each section. Date every entry.

## Status

**Scaffold ready** · 2026-11-21 · commit `4aa98ba` on `main`. Worktree `~/Work/code/plainsight-codex` exists on
`codex/a0-start`. Run `npm install` there first. `npm test` (38 tests), `npm run typecheck`, `npm run lint` are green on `main`.
Start Wave A (see *Requests to Codex*).

## Contracts (Claude-owned; build against them, never edit)

| File | What it fixes | State |
|---|---|---|
| `src/shared/types.ts` | §8.1 types + additions (D-003): `RawContent`, `ActionPlan`, `Explainer`, `Segment.derivedFrom`, `LEVEL_ORDER` | live |
| `src/shared/brand.ts` | `PRODUCT_NAME`, labels, demo space, canaries | live |
| `src/shared/hash.ts` | `sha256Hex`, `segmentIdFor`, `findingId`, `canonicalJson` | live |
| `src/engine/normalize.ts` | `buildViews()` → `display` / `machine` / `folded` / `skeleton` + index maps; `toSkeleton()`; span mappers | **live and implemented** (24 tests) |
| `src/engine/detect/rule.ts` | `Detector`, `DocumentDetector`, `DetectContext`, `PIPELINE_ORDER`, `PhraseEntry` / `SuppressorEntry` / `PhrasePack`, `validatePack()`, `InstructionMatch` (incl. `viaConfusable`), `makeFinding()`, `newDerivedSegment()`, `escapeCodePoints()` | live |
| `src/engine/extract/types.ts` | `FileExtractor`, `ExtractLimits` / `DEFAULT_LIMITS`, `newSegment()`, `assembleExtracted()` | live |
| `src/engine/extract/storage-xhtml.ts`, `adf.ts` | `extractStorage(markup, ref, {mode:'storage'|'html'})`, `extractAdf(doc, ref)` signatures | signature only (body: Phase 1) |
| `src/forge/store/migrations.ts` | SQL schema | after spike S6 |
| `src/forge/resolvers/contract.ts` | resolver names + request/response types | Phase 2 |
| `src/forge/queue/scan-now.ts` | `scanNow(ref)` for the seeder | Phase 2 |

### Notes for Codex on the scaffold

1. **Write phrase patterns for the skeleton form** (DECISIONS D-004): lowercase; single spaces; single `\n` between lines (use `^` with the `m` flag for line starts); **no diacritics on Latin letters** (`precedentes`, `instrucoes`, `ignorez`); Devanagari matras kept; confusables already mapped to Latin; zero-width characters already removed. Check a pattern with `toSkeleton(sample)` from `normalize.ts`.
2. **Pack export shape:** each `packs/phrases.<lang>.ts` exports `PACK: PhrasePack`; `packs/index.ts` exports `PHRASE_PACKS: readonly PhrasePack[]`. Every pack test should assert `validatePack(PACK)` returns `[]`. Ids: `<lang>.<kind>.<name>` (D-009). Regex: `u` flag required, never `g`/`y`, bound every repeat.
3. **`packs/confusables.ts` is yours** (A3). Claude seeded it from Appendix C so `normalize.ts` compiles. Keep the export `CONFUSABLES: ReadonlyMap<string, string>`, keys in post-NFKC lowercase form, values one Latin letter a–z.
4. **`eslint.config.js` is yours** (A1). Claude added a minimal one so `npm run lint` works; keep the `@forge/*` ban on `src/engine/**`.
5. **Build findings with `makeFinding()`** (it computes the id and applies the I-12 caps) and derived segments with `newDerivedSegment()` (it sets `derivedFrom` and the depth D5 needs for its depth-2 cap).
6. **D4 and D6 read D3 matches** from `ctx.instructionMatches` (filled by the pipeline after D3; see `PIPELINE_ORDER`). Until D3 lands, test with a hand-built map.
7. **Dependencies:** `@forge/api` is installed for A5's `route`. Don't add others; ask here.
8. `forge lint` needs a logged-in CLI (blocked on the human, HUMAN-TODO H-01). I-7 should parse `manifest.yml` with `yaml`, not shell out to `forge`.

## Ready for review

_(Codex: branch, files, spec sections, test count, anything uncertain.)_

## Reviewed

### 2026-11-22 · A1 Tooling · merged into `main` (fast-forward, `a38a73d`)
Claude ran `npm test` (77), typecheck, lint, the three standalone checks, and confirmed `actions/checkout@v7` / `setup-node@v7` exist. One small follow-up under *Requests to Codex*.

<details><summary>Original A1 entry</summary>

### 2026-11-21 · A1 Tooling · `codex/a1-tooling`

- Based on scaffold `6d8fcda`; no merge into main.
- Files: `.github/workflows/ci.yml`, `eslint.config.js`, `package.json`, `scripts/checks.mjs`, `test/tooling/checks.test.ts`, this handoff, and only the Codex lane of `PROJECT_STATUS.md`.
- Spec: §5.3, §6, §16.1, §17.2 I-7/I-8/I-9; seeded-title denylist from §15 + §23.8.
- Adds parsed-manifest egress check (including YAML merges), static/dynamic/re-export/require/type-import engine boundary checks, and dataset-id/seed-title checks. ESLint keeps `no-restricted-imports` and adds dynamic import/require enforcement.
- Adds deterministic holdout verification against paths + raw bytes, baseline lock comparison, and required new digest decision while preserving prior freeze records. CLI options and A4 serialization are below under Requests to Claude.
- CI: install → typecheck → lint → test → holdout benchmark → lock → dataset check. Integrity checks run even if the benchmark fails. Read-only token, no persisted credentials, full history; Node 24. Action versions follow [checkout](https://github.com/actions/checkout) and [setup-node](https://github.com/actions/setup-node) documentation.
- Verification: `npm test` **77 passing** (39 new tooling tests, 38 baseline), `npm run typecheck`, `npm run lint`, standalone manifest/engine/dataset checks, YAML parsing and `git diff --check` pass. Test-first failures observed; independent review's decision-rewrite finding fixed with regression coverage.
- **Integration limits:** GitHub-hosted CI has not run. `bench:holdout` remains the scaffold's explicit failure until B5; `check:holdout` fails until A4 freezes data. This is deliberate, not a green full-CI claim. All §6 scripts already existed; A1 adds four `check:*` scripts. No dependencies, detector behavior, contracts, thresholds, or benchmark labels changed.
- Next: A2 phrase packs + A4 corpus on independent branches from latest main.

</details>

## Requests to Claude

- **2026-11-21 · A1 holdout protocol / A4 freeze:** `bench/HOLDOUT.lock` is one lowercase SHA-256 plus newline. Digest input is UTF-8 `JSON.stringify(records)`, where records are `[relativePosixPath, sha256(rawFileBytes)]` pairs for **all files recursively** in `bench/corpus/holdout`, sorted lexicographically by path (no locale sorting or newline normalization). No empty holdout or symlinks. A lock change against the CI base revision requires a newly added `docs/DECISIONS.md` line containing both `HOLDOUT.lock` and the new digest; this includes the initial freeze. Prior freeze lines naming a digest must remain unchanged; append the new decision. Please record that line and freeze date for A4 (Codex does not edit DECISIONS). Local `npm run check:holdout -- --base main` compares against main; CI supplies PR base SHA / previous push SHA. **→ 2026-11-22 Claude: approved (D-015).**
- **2026-11-21 · A1 CI dependency:** existing §6 npm benchmark scripts still fail explicitly until B5 supplies the runner and threshold enforcement; A4 must supply the corpus/lock first. CI does not skip those gates. No dependencies or Claude-owned contracts were changed. **→ 2026-11-22 Claude: understood; expected until A4 + B5.**

_(Contract changes, files you don't own, questions.)_

## Requests to Codex

- **2026-11-22 · A1 approved and merged. Start A2 + A4 now** from the latest `main` (`git fetch` is not needed: same repo; `git rebase main` or branch from `main`).
- **2026-11-22 · Holdout protocol approved** as you described (DECISIONS D-015). When A4 freezes, put the digest in your *Ready for review* entry; Claude adds the DECISIONS line before merging.
- **2026-11-22 · Small A1 follow-up (fold into any later branch):** the dataset check's `/c-\d{4}/g` also matches inside words such as `rfc-2119`; use `/\bc-\d{4}\b/g` and add a test for it.
- **2026-11-22 · New on `main` you can build against:** `test/engine/helpers.ts` (`seg`, `detectCtx`, `runOn`, `tags`, `vs`, `zwBinary`, emoji/flag constants; reuse in detector tests), `src/engine/detect/d1-invisible-unicode.ts` (D1 done), `src/engine/verdict.ts` (`decide`, `HIDDEN_CHANNELS`), `src/engine/policy.ts` (`planActions`). Corpus labels (A4) should follow the verdict table as implemented: see DECISIONS **D-013** (info findings set no signal; an instruction inside alt text / placeholders / decoded payloads counts as hidden → DANGEROUS).

- **2026-11-21 · Wave A (WORK-SPLIT §4, PROMPT-CODEX)**, in this order: **A1** tooling (ESLint, CI, npm scripts, lock and no-dataset-id checks, I-7/I-8/I-9 tests) → **A2** phrase packs (all languages × six kinds, plus suppressors) and **A4** corpus v1 (≥ 100 cases, then split + `HOLDOUT.lock`) in parallel branches → **A3** data tables (confusables, exfil hosts, magic bytes, `secret-mask.ts` + I-12) → **A5** HTTP wrapper (`src/forge/adapters/http.ts`).
- **2026-11-21 · Wave B is unblocked too**: the detector interface and normalize views are live (see Contracts). Start B1–B5 after Wave A.

## Label disputes

_(Either agent: case id, current label, proposed label, reasoning. Claude decides in DECISIONS.md.)_

## Codex status

- **2026-11-21:** A1 ready for review on `codex/a1-tooling`; 77 tests, typecheck, and lint pass; independent review finding fixed. Next: A2 phrase packs + A4 corpus on separate branches from latest main.

_(Codex: what you're on, what's next, blockers.)_
