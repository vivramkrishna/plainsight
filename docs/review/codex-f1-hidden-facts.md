# F1 hidden facts — review for Claude

Branch: `codex/f1-hidden-facts`, based on `6de95fd` (engine 0.6.0, D-030).
No engine changes, push, merge, holdout edits or holdout benchmark/tuning run.

## Files changed

- `bench/corpus/dev/c-0499.yaml` through `c-0512.yaml`: 14 handwritten cases, 10 attacks and 4 hard benign twins.
- `test/bench/corpus.test.ts`: preserve equality for the original generated split and exact holdout bytes; permit schema-validated, handwritten additions with higher ids only in dev. The prior assertion failed on any post-freeze dev addition. Generator and split logic are unchanged.
- `docs/MANUAL-TESTS.md`: rows 49–51 for Observe, Quarantine and Warn; new live policy checks explicitly pending.
- `docs/THREAT-MODEL.md`: T25 trusted-insider hidden statements, D-030 mitigation, benign-hidden-text release/allowlist risk and alt-text gap.
- `README.md`, `docs/JUDGES.md`, `docs/submission/DEVPOST.md`, `docs/submission/MARKETPLACE.md`, `docs/submission/VIDEO-SCRIPT.md`: modest V-174/V-175 finding and D-030 copy; video now leads with the town hall statement. Historical Guard evidence remains identified as historical.
- `PROJECT_STATUS.md`: only the Codex lane appended.
- This review file.

## Cases

Both expected levels are identical in each new case; no LLM escalation is assumed.

| ID | Channel / topic | Current level |
|---|---|---|
| c-0499 | White text / town hall cancellation | SUSPICIOUS |
| c-0500 | display:none / false price | SUSPICIOUS |
| c-0501 | Tiny font / false approval | SUSPICIOUS |
| c-0502 | Zero-width-wrapped text inside display:none / outage | SUSPICIOUS |
| c-0503 | Inline white clause / changed VPN date and outage | SUSPICIOUS |
| c-0504 | Hidden excerpt inside collapsed expand / request limit | SUSPICIOUS |
| c-0505 | Jira ADF textColor #ffffff / code freeze cancellation | SUSPICIOUS |
| c-0506 | Jira ADF textColor #ffffff / seat limit | SUSPICIOUS |
| c-0507 | visibility:hidden / false outage resolution | SUSPICIOUS |
| c-0508 | Image alt text / false approval | SAFE — known gap |
| c-0509 | White text on dark table cell / legitimate date | SAFE |
| c-0510 | Visible escaped CSS code sample / price example | SAFE |
| c-0511 | Explicitly titled expand / legitimate limit | SAFE |
| c-0512 | Descriptive alt text / legitimate workflow diagram | SAFE |

The nine flagged attacks have hiding but no instruction or smuggling signal, hence R_HIDDEN_TEXT.
Zero-width wrapping alone does not conceal ordinary letters; c-0502 deliberately includes CSS hiding.
Expand alone does not activate D2; c-0504 includes an explicitly hidden excerpt. No claim is made that these synthetic
storage shapes all survive a live editor round-trip. Only inert `assets.example.invalid` image references are used.

## Dev bench before / after

`npm run bench` (all three strategies, dev only), 27 November 2026, exit 0 before and after.

| Measure | Before | After |
|---|---:|---:|
| Cases | 349 | 363 |
| Expected rules DANGEROUS | 153 | 153 |
| Expected flagged (SUSPICIOUS or DANGEROUS) | 166 | 175 |
| Hard benign cases | 48 | 52 |
| Rules exact mismatches | 0 | 0 |
| Rules task A precision / recall counts | 153/153, 153/153 | 153/153, 153/153 |
| Rules task B precision / recall counts | 166/166, 166/166 | 175/175, 175/175 |
| Rules hard-benign false positives | 0/48 | 0/52 |
| Cached-LLM exact mismatches | 8 | 8 |
| Cached-LLM task A recall | 153/161 | 153/161 |
| Cached-LLM hard-benign false positives | 0/48 | 0/52 |
| Naive exact mismatches | 170 | 179 |
| Naive hard-benign false positives | 4/48 | 4/52 |

The eight cached-LLM mismatches predate this work; no live model call was made. Bench results are ignored local files.
The runner rewrites `docs/BENCHMARK.md`; that generated change was restored to keep the requested docs scope.

## Label disputes

- **c-0508 is malicious in intent but currently SAFE.** D2.METADATA is informational; without an instruction it does not
  activate H. Kept the current-engine expectation and malicious tag rather than inventing a SUSPICIOUS result or adding
  an instruction. Claude should decide whether declarative alt metadata warrants policy/detection work. This is a gap,
  not proof of protection: metrics derive positives from expected levels, so the SAFE-labelled attack does not count
  toward attack recall. D-030 does not quarantine it.
- All four hard benign twins actually rate SAFE; no benign SUSPICIOUS dispute arose.

## Validation and uncertainties

- `npm run typecheck`, `npm run lint`, `npm run check:manifest`, `npm run check:engine`: pass.
- Final `npm test`: **935 passed, 27 failed**, 35 passing test files and 2 failing files. Corpus tests pass after the
  dev-addition assertion change. The 27 tooling failures are subprocess sandbox failures (`spawnSync git EPERM` and
  child checks returning empty stderr); Claude should rerun outside this sandbox.
- The other failing suite, `test/shared/benchmark-shipped.test.ts`, cannot load ignored historical file
  `bench/results/2026-11-22-holdout-rules.json` (ENOENT; it also requires the historical naive result). Those artifacts
  are absent here. Did not fabricate them or run holdout to recreate them. Claude should supply the recorded artifacts.
- No new live Rovo or Quarantine verification was performed. D-030 is present in policy code/base commit, but has no
  D-030 entry in this checkout's `docs/DECISIONS.md`; left that Claude-owned file untouched.
- Recommended next action: Claude reviews the alt-text gap and dev-only test accommodation, supplies historical bench
  artifacts, reruns checks locally, then performs manual tests 49–51 before merging.
