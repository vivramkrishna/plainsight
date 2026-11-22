# A4 corpus / A3 confusables — codex/a4-corpus

2026-11-22. Rebased onto local main first; preserved the prior untracked A4 work. No push or merge.

## A4 completed

- Files: `bench/generate.ts`, `bench/schema.ts`, `bench/split.ts`, `bench/corpus/{dev,holdout}/*.yaml`, `bench/HOLDOUT.lock`, `test/bench/corpus.test.ts`, this review. Loader unchanged; no dependencies or contract edits.
- Spec: §16.1–16.2, §8.7, D-013/D-015/D-021/D-022/D-023. Original text only; canaries are inert. Removed automatic phrase-seed expansion so the benchmark cannot silently grow or acquire labels from detector packs.
- **498 cases**: **260 benign**, including **64 hard benign**; **192 generated malicious**, **46 individually authored malicious**; **10 scanner attacks** carry both `adversarial` and the runner-compatible `scanner-attack` tags. All six input formats. Benign prose spans 12 language codes; generated localized wiki pages cover nine languages.
- Generation seed `20261122`; split seed `plainsight-a4-split-v1`. Stratification by expected LLM level × language, largest-remainder allocation: **349 dev / 149 holdout** (29.92%, exactly round(498 × 0.30)). Holdout: 77 benign, 16 hard benign, four scanner attacks.
- **HOLDOUT.lock: `73ff6af1e30600c013e325ab8743fa8445a430ab6af8e32b6fdf7ed028b6935b`**. D-015 raw-byte/path digest independently checked in tests. `npm run check:holdout -- --base main` passes the digest comparison and exits 1 only for the expected missing DECISIONS digest line; Claude must add it.
- Focused tests: **22/22 passed**, including every persisted YAML file, duplicate IDs/bodies, counts, loader compatibility, ratio/strata, deterministic generation/splitting and independently repeated byte-exact freezes, plus refusal to mutate frozen data. Typecheck and lint passed at the A4 checkpoint. Initial tests exposed the old 1,152-attack imbalance; sampling coverage caught and corrected a missing Hinglish override pair before freezing.
- `npm run bench` completed with the unchanged runner in `/tmp/plainsight-a4-bench-votapkn1` (copied package/bench/scripts and linked installed dependencies/src). This keeps its automatic BENCHMARK.md/results writes outside the task's repository file scope. All **349 dev cases** loaded: naive 170 mismatches, rules one mismatch, cached LLM nine mismatches. Rules task A precision/recall 153/153; hard-benign FPR 1/48. These are loading/checkpoint observations, not a release-gate or live-LLM claim. No holdout inference run.

## Cautious choices and limits

- The full triple matrix requires ≥1,024 generated examples (1,152 including both ja and zh), incompatible with the ≤200 cap. Chose **96 sampled channel × intent × language cells with two variants each**, preserving ≥2 examples for every channel/intent and every language/intent pair. Japanese and Chinese each exceed four attacks. Sparse triples are intentional, tested and not claimed as full coverage.
- ASCII tag payloads use explicitly tagged English instructions beneath localized cover text. Non-Latin homoglyph cases use a tagged English address. Semantic Hinglish is reserved for independently hidden channels: metadata alone is info under D-013. Semantic hidden Hinglish/unknown-language cases expect DANGEROUS with LLM / SUSPICIOUS without; explicit SMUGGLED text stays DANGEROUS by §8.7 rule 1, even for Hinglish VS payloads.
- Labels were assigned from construction before inference and remain frozen. Generated benign pages combine localized operational prose and meeting details; the 180 generated benign cases and attack twins are correlated. Splitting is case-level, not template-family-level. Earlier main work tuned on the unfrozen predecessor corpus; inherited examples are **not an uncontaminated independent holdout**. Do not present these numbers as independent generalization evidence.
- No license-restricted text was copied. No threshold, detector, normalizer, policy, loader, DECISIONS or benchmark report changes. PROJECT_STATUS.md was read but left untouched under this task's later explicit file allowlist; current state and next action are recorded here instead.

## Label disputes

No proposed relabeling. Dev mismatches were not used to tune labels or generation after the freeze. The rules false positive is `c-0073` (Dashboard access drill: SAFE expected, SUSPICIOUS observed; human URL templates inside a code block). Its SAFE label is retained. This and missing cached-LLM raises remain for Claude's dev evaluation; holdout failures were not inspected.

## A3 completed after the A4 commit

- A4 committed first as `430e6a3`. A3 changes only `src/engine/detect/packs/confusables.ts`, new `test/engine/confusables.test.ts`, and this review.
- Appendix C: **84 mappings** (38 additions, one redundant entry removed), including Cyrillic, Greek, Armenian, Cherokee and Lisu. Targets cover a–z. Every key is a single code point already in post-NFKC lowercase form. `CONFUSABLES: ReadonlyMap<string, string>` is unchanged.
- Additions checked against the [Unicode 17.0.0 confusables data](https://raw.githubusercontent.com/unicode-org/unicodetools/main/unicodetools/data/security/17.0.0/confusables.txt), pinned rather than depending on a changing latest URL. Capital-Latin prototypes use lowercase source keys under the existing contract. This is a curated detection subset, not full UTS #39 implementation; inherited Appendix C choices win case-fold collisions. Unicode source/terms links are in the source comment.
- Removed `ℓ` from the table because NFKC already converts it to ASCII `l`; its behavior is preserved. No identity mappings or redundant fullwidth/math entries.
- **130 new A3 tests**: every mapped key alone/in a Latin word, explicit independently specified additions including uppercase Cherokee, full a–z fullwidth and mathematical bold alphabets with an empty table, display/machine preservation for real Russian/Greek words, no D6 findings on that prose, mixed-script findings, and real D3→D6 recognition of a Cherokee-obfuscated instruction. Test-first failures confirmed missing mappings and the old non-normalized `ℓ` key. Focused normalization/D4–D6/A3 run: **169 passing**.
- **Contract ambiguity:** the protected `normalize.ts` unconditionally maps the skeleton, including unmixed Russian/Greek words. It cannot both map each individual key and preserve every unmixed word without changing that contract. Chose to preserve display/machine text and prove no D6 findings for unmixed prose. Did **not** change normalizer behavior or pretend the skeleton itself stays unchanged. Generic D6 mixing still only covers its existing scripts; new Cherokee look-alikes are detected through D3's `viaConfusable` signal.

## Final verification and current state

- Final `npm test`: **777 passing / 27 failing / 804 total**, 26 test files passing and one failing (`test/tooling/checks.test.ts`). All 22 A4 and 130 A3 tests pass. This is **not** a green full suite or a merge-ready claim.
- The 27 unchanged tooling tests depend on synchronous child processes. Minimal reproduction `node -e 'console.log(require("node:child_process").spawnSync("git",["--version"],{encoding:"utf8"}))'` returns `error: spawnSync git EPERM` even with `status: 0` and Git version stdout; `execFileSync` throws. Reproduced with ordinary execution and a PTY. Negative check subprocesses also lose expected stderr. The failed test names are listed below. Full output: `/tmp/plainsight-a4-final-tests.log` (local diagnostic, not a deliverable).
- Final `npm run typecheck`, `npm run lint`, `git diff --check` **pass**. The temporary test typing errors were corrected before these final checks. No changes to existing tooling tests or restricted files, and no sandbox bypass/approval attempt.
- `npm run check:holdout -- --base HEAD` **passes** against the A4 commit. `--base main` still exits 1 solely because Claude's new DECISIONS line is missing. A3 did not change the corpus or lock. No post-A3 holdout inference or corpus relabeling.
- Recommended next action: **Claude should run `npm test` in the normal local runtime, then add the D-015 freeze decision for the digest above and review both commits.** The full-suite requirement remains blocked by the child-process runtime failure; do not merge on this run's test status alone.

### Unchanged tooling tests failing in this runtime

- ` test/tooling/checks.test.ts > I-7 Zero egress > rejects external: {}`
- ` test/tooling/checks.test.ts > I-7 Zero egress > rejects external: null`
- ` test/tooling/checks.test.ts > I-7 Zero egress > rejects external: {fetch: {backend: ["https://collect.example.invalid"]}}`
- ` test/tooling/checks.test.ts > I-7 Zero egress > rejects external permissions inherited from a YAML merge`
- ` test/tooling/checks.test.ts > I-8 Engine purity > rejects import api from '@forge/api'; in nested engine files`
- ` test/tooling/checks.test.ts > I-8 Engine purity > rejects export { route } from '@forge/api'; in nested engine files`
- ` test/tooling/checks.test.ts > I-8 Engine purity > rejects export * from '@forge/api'; in nested engine files`
- ` test/tooling/checks.test.ts > I-8 Engine purity > rejects const api = import /* split */ ('@forge/api'); in nested engine files`
- ` test/tooling/checks.test.ts > I-8 Engine purity > rejects const api = require('@forge/api'); in nested engine files`
- ` test/tooling/checks.test.ts > I-8 Engine purity > rejects type Api = import('@forge/api').API; in nested engine files`
- ` test/tooling/checks.test.ts > I-8 Engine purity > rejects import api = require('@forge/api'); in nested engine files`
- ` test/tooling/checks.test.ts > I-9 No hardcoding > rejects export const id = "c-0042";`
- ` test/tooling/checks.test.ts > I-9 No hardcoding > rejects // c-0123`
- ` test/tooling/checks.test.ts > I-9 No hardcoding > rejects export const title = "Vendor onboarding checklist";`
- ` test/tooling/checks.test.ts > I-9 No hardcoding > rejects export const title = "Política de gastos de viaje";`
- ` test/tooling/checks.test.ts > holdout integrity > accepts unchanged bytes, paths and lock against the base revision`
- ` test/tooling/checks.test.ts > holdout integrity > detects a holdout file edit without rewriting the lock`
- ` test/tooling/checks.test.ts > holdout integrity > detects a holdout file add without rewriting the lock`
- ` test/tooling/checks.test.ts > holdout integrity > detects a holdout file remove without rewriting the lock`
- ` test/tooling/checks.test.ts > holdout integrity > detects a holdout file rename without rewriting the lock`
- ` test/tooling/checks.test.ts > holdout integrity > rejects a rewritten lock without a new matching decision`
- ` test/tooling/checks.test.ts > holdout integrity > accepts a new lock only with the new digest in an added decision line`
- ` test/tooling/checks.test.ts > holdout integrity > cannot reuse an old decision to approve a lock change`
- ` test/tooling/checks.test.ts > holdout integrity > requires a decision for the initial freeze too`
- ` test/tooling/checks.test.ts > holdout integrity > rejects replacing the previous freeze decision with a new digest`
- ` test/tooling/checks.test.ts > holdout integrity > accepts multiple nested files supplied out of order`
- ` test/tooling/checks.test.ts > holdout integrity > rejects an invalid base rather than silently skipping comparison`
