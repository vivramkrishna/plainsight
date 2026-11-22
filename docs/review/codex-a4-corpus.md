# A4 corpus / A3 confusables — codex/a4-corpus

2026-11-22. Rebased onto local main first; preserved the prior untracked A4 work. No push or merge.

## A4 completed

- Files: `bench/generate.ts`, `bench/schema.ts`, `bench/split.ts`, `bench/corpus/{dev,holdout}/*.yaml`, `bench/HOLDOUT.lock`, `test/bench/corpus.test.ts`, this review. Loader unchanged; no dependencies or contract edits.
- Spec: §16.1–16.2, §8.7, D-013/D-015/D-021/D-022/D-023. Original text only; canaries are inert. Removed automatic phrase-seed expansion so the benchmark cannot silently grow or acquire labels from detector packs.
- **498 cases**: **260 benign**, including **64 hard benign**; **192 generated malicious**, **46 individually authored malicious**; **10 scanner attacks** carry both `adversarial` and the runner-compatible `scanner-attack` tags. All six input formats. Benign prose spans 13 language codes; generated localized wiki pages cover nine languages.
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

No proposed relabeling. Dev mismatches were not used to tune labels or generation after the freeze. The rules false positive and missing cached-LLM raises remain for Claude's dev evaluation; holdout failures were not inspected.

## Next action

Complete A3 in a separate commit, then run the full test suite, typecheck and lint; Claude subsequently records the digest in DECISIONS and reviews the branch.
