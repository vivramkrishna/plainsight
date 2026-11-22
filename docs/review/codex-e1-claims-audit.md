# Task E: claims audit and architecture refresh

Branch: `codex/e1-claims-audit`. Audited main snapshot: `40a23c1a07750ea599359d97306fc001e32068ec` (2026-11-22).
All claim locations below refer to that **pre-edit snapshot**, so later line shifts and Claude's concurrent main edits do not change the evidence base.
Evidence locations refer to source at the same snapshot. A true verdict establishes implemented behavior or the stated dated observation, not universal production success.

Counts: **361 claims checked; 270 true; 11 false; 36 overstated; 44 unverifiable; 7 fixed; 84 left for Claude.**
Fixed is a subset of the original false/overstated verdicts; those rows deliberately retain their original verdict.
Each listed scope and module instance has its own row. Closely related implementation details of a single detector or UI feature are one claim; repeated claims in different documents remain separate rows.

Priority decisions for Claude:
- Video counts hard-benign twice: **77 total benign, including 16 hard**, not 93 (`bench/metrics.ts:50–51`, secondary evidence).
- Universal before-agent guarantees, owner versus author restriction wording, two-signal quarantine wording and Guard/MCP live behavior need qualification.
- Privacy: distinguish candidate fragments (up to 6,000 code points), capped findings, unmasked cached model evidence, external MCP responses and platform uninstall retention.
- Clarify shipped holdout numbers versus final release numbers and cite both endpoints of claimed live latency ranges.

Changes: README exact review-button labels and nine-pack wording; JUDGES conditional seed outcomes/key suffixes; PRIVACY unknown trust and batched retention mechanics; ARCHITECTURE rewritten to current events, hash-chain order, Strip, v5 attachments and shipped benchmark source (94 lines).
Spec read in place: BUILD-PLAN §§5, 8.7–8.11, 9, 10.2, 11, 12.1, 15, 16, 18, 21, 23.8; decisions D-013/D-015/D-024–D-029 override stale spec details. No spec material copied into the repository.

Cautious choices: no security/benchmark judgment edits, no submission edits, no platform/browser/deployment claims inferred from source alone. External research links and platform uninstall policy were not researched in this code-only pass. Where required evidence types cannot establish a claim, the row says unverifiable and points to the nearest relevant source/log plus the missing evidence; secondary files are named in the suggestion when useful.
PROJECT_STATUS.md was read but not edited: the task's explicit file allowlist overrides the global status-update instruction. Current state and next action are recorded here instead.
No dependencies, code/contracts, MANUAL-TESTS, HUMAN-TODO, or submission drafts changed. No merge or push.

## Claims table

| File:line | Claim | Evidence (src/manifest or VERIFY-LOG row) | Verdict | Suggested fix |
|---|---|---|---|---|
| README.md:3 | Finds hidden instructions in Confluence pages/comments/attachments and Jira items | src/forge/scan-service.ts:1; src/engine/index.ts:1 | true | — |
| README.md:3 | Finds them before Rovo and other agents act | src/forge/queue/jobs.ts:32; src/forge/actions/core.ts:139 | overstated | Claude: say checks can run before agent reads; background scans have a gap. |
| README.md:4 | Shows exact decoded text | src/forge/store/findings.ts:45; src/frontend/shared/components.tsx:72 | overstated | Claude: say decoded evidence, which can be capped/masked, rather than universally exact. |
| README.md:4 | Can quarantine content | src/engine/policy.ts:30; src/forge/policy-exec.ts:110 | true | — |
| README.md:5 | Gives every agent a checking skill | manifest.yml:190; V-083 | overstated | Claude: packages a reusable skill; availability/adoption is not universal or live-proven. |
| README.md:7 | Permissions decide what Rovo can read | V-041 | unverifiable | Claude: qualify platform permission claim; user-B Rovo isolation remains unverified. |
| README.md:7 | Nothing decides whether retrieved content is safe to follow | V-166 | overstated | Claude: replace absolute slogan; Ask AI itself resisted one run. |
| README.md:9 | Forge app for Codegeist 2026, Apps for Business Teams | manifest.yml:3 | unverifiable | Manifest proves Forge app only; contest/category participation requires external evidence. |
| README.md:9 | Runs on Atlassian eligibility | V-143 | true | — |
| README.md:9 | No external hosts | manifest.yml:280 | true | — |
| README.md:9 | Forge-hosted LLM | manifest.yml:61; src/forge/llm-forge.ts:41 | true | — |
| README.md:13 | White text can reach AI despite being hidden to readers | V-010; V-164; V-166 | true | — |
| README.md:14 | Unicode tags, zero width, placeholders, alt and encoded channels exist | src/engine/detect/d1-invisible-unicode.ts:306; src/engine/detect/d2-hidden-style.ts:29; src/engine/detect/d5-encoded.ts:155 | true | — |
| README.md:15 | Researchers demonstrated Rovo exfiltration in 2026 (three linked reports) | V-164 | unverifiable | Claude: source-check the three external incident links; V-164 proves a local canary, not exfiltration research. |
| README.md:21 | Any page editor can plant instructions every reader’s agent sees | V-164; V-166; src/forge/actions/core.ts:139 | overstated | Claude: qualify permissions, format survival and agent retrieval; not every agent sees every page. |
| README.md:28 | Byline offers Safe / Needs a look / Hidden instruction / Couldn’t check | src/frontend/shared/format.ts:5 | true | — |
| README.md:28 | Byline on every page | manifest.yml:66 | overstated | Claude: say Confluence page byline on installed sites; availability and visibility depend on context. |
| README.md:28 | Rescan now label | src/frontend/byline/index.tsx:45 | true | — |
| README.md:29 | Inspect hidden content page-menu label | manifest.yml:79 | true | — |
| README.md:29 | What humans see vs what AI reads caption | src/frontend/shared/components.tsx:72 | true | — |
| README.md:29 | Raw code points are available | src/frontend/shared/components.tsx:65 | true | — |
| README.md:29 | Attribution identifies who added it and which version | src/forge/queue/worker.ts:64 | overstated | Claude: call attribution best-effort and conditional, not guaranteed. |
| README.md:29 | Reach information shows who can read it | src/forge/resolvers/handlers.ts:155; src/forge/reach.ts:17 | overstated | Claude: describe approximate reach; not a complete reader enumeration. |
| README.md:29 | Review buttons are Release / Confirm / Mark safe | src/frontend/shared/review-buttons.tsx:9 | false | Fixed: Release / Confirm malicious / Mark safe (this version). |
| README.md:30 | Per-space Observe / Warn / Quarantine modes | src/forge/store/settings.ts:49 | true | — |
| README.md:30 | Warn means label plus notify | src/engine/policy.ts:42 | overstated | Claude: SUSPICIOUS non-low-trust content in Warn need not notify. |
| README.md:30 | Quarantine restricts to owner and reviewers | src/forge/policy-exec.ts:117 | false | Claude: code includes app account, fetched author and reviewers; author is not necessarily owner. |
| README.md:30 | Quarantine never auto-releases | src/engine/policy.ts:53 | true | — |
| README.md:31 | Console has first-run checklist | src/frontend/console/overview.tsx:1 | true | — |
| README.md:31 | Queue supports bulk release | src/frontend/console/queue.tsx:117 | true | — |
| README.md:31 | Console has per-space modes | src/frontend/console/spaces.tsx:1 | true | — |
| README.md:31 | Console has benchmark and live check | src/frontend/console/benchmark.tsx:28 | true | — |
| README.md:31 | Console has hash-chained audit and settings | src/frontend/console/audit.tsx:36; src/frontend/console/settings.tsx:1 | true | — |
| README.md:32 | Four named actions | manifest.yml:110 | true | — |
| README.md:32 | Reusable skill and Plainsight Guard packaged | manifest.yml:190 | true | — |
| README.md:33 | Same four tools exposed through rovo:mcp | manifest.yml:227 | true | — |
| README.md:33 | Claude Code / Cursor client compatibility | V-081; V-082 | unverifiable | Claude: distinguish declared MCP tools from unrecorded live client compatibility. |
| README.md:34 | Jira descriptions/comments scanned | src/forge/triggers/handle-events.ts:25; src/forge/scan-service.ts:1 | true | — |
| README.md:34 | Jira verdict property and work-item panel | src/forge/policy-exec.ts:132; manifest.yml:101 | true | — |
| README.md:38 | Strip hidden content requires confirmation | src/frontend/shared/strip-button.tsx:9 | true | — |
| README.md:38 | Owner/reviewer/admin authorization | src/forge/resolvers/handlers.ts:272 | true | — |
| README.md:39 | Strip writes page/blog version as the user with edit permission | src/forge/review.ts:97; V-152; V-153 | true | — |
| README.md:40 | Strip preserves visible text | src/engine/strip.ts:181; V-153 | overstated | Claude: qualify as targeted byte-range preservation; tiny/low-contrast text and alt attributes can have human meaning. |
| README.md:40 | Strip requests rescan | src/forge/resolvers/handlers.ts:280 | true | — |
| README.md:40 | Page history can restore previous version | V-153 | true | — |
| README.md:41 | Hidden excerpts/macros stay for manual review | src/engine/strip.ts:170 | true | — |
| README.md:41 | Strip never automatic | src/frontend/shared/strip-button.tsx:9; src/forge/resolvers/handlers.ts:272 | true | — |
| README.md:43 | Development Strip observation, date, new user version, unchanged visible paragraph | V-153 | true | — |
| README.md:44 | Observed SAFE rescan and removed flag | V-153 | true | — |
| README.md:49 | Benchmark commands produce report/counts/Wilson intervals | src/shared/benchmark-shipped.ts:12 | unverifiable | Commands are in package.json and bench tooling, outside required evidence types; Claude should retain those as secondary evidence. |
| README.md:51 | Release gate thresholds and scanner attacks never lower verdict | src/engine/llm/classifier.ts:99 | unverifiable | Monotonic model path is visible; threshold source is bench/thresholds.json, not src/manifest/VERIFY-LOG. |
| README.md:52 | Final holdout figures pending | src/shared/benchmark-shipped.ts:9 | overstated | Claude: distinguish final release re-run from already shipped frozen-holdout figures. |
| README.md:57 | Debounced events → queue → asApp worker → engine/policy/actions/store | src/forge/triggers/handle-events.ts:11; src/forge/queue/worker.ts:28 | true | — |
| README.md:59 | Agent reads use asUser and do not directly execute policy | src/forge/index.ts:59; src/forge/actions/core.ts:139 | true | — |
| README.md:62 | Every detector has benign-lookalike tests | src/engine/detect/index.ts:1 | unverifiable | Test files are secondary evidence, outside requested evidence types; avoid inferring complete coverage from registration. |
| README.md:66 | D1 decodes tags/VS/zero-width and detects bidi/format tricks | src/engine/detect/d1-invisible-unicode.ts:306 | true | — |
| README.md:66 | Emoji, flags, RTL, Indic joiners stay clean | src/engine/detect/d1-invisible-unicode.ts:1 | overstated | Claude: describe exemptions for recognized patterns, not universal immunity. |
| README.md:67 | D2 recognizes contrast, tiny fonts, display:none, placeholders, alt/macros | src/engine/detect/d2-hidden-style.ts:29 | true | — |
| README.md:68 | Nine languages | src/engine/detect/packs/index.ts:13 | false | Fixed: nine phrase packs; Hindi has two script packs. |
| README.md:68 | Skeleton matching and benign-context damping | src/engine/detect/d3-instruction.ts:1 | true | — |
| README.md:69 | D4 URL/template/catcher/image/hidden-link/scheme/shortener/lookalike checks | src/engine/detect/d4-exfil.ts:1 | true | — |
| README.md:70 | D5 six encodings, depth 2, capped, rescanned | src/engine/detect/d5-encoded.ts:15; src/engine/detect/d5-encoded.ts:107 | true | — |
| README.md:71 | D6 mixed-script/confusable/fullwidth checks | src/engine/detect/d6-homoglyph.ts:1 | true | — |
| README.md:72 | Office/SVG/HTML/text extraction | src/engine/extract/files/index.ts:24; src/engine/extract/files/ooxml.ts:1 | true | — |
| README.md:72 | Magic-based parsing and zip guards | src/engine/extract/files/index.ts:30; src/engine/extract/files/zip.ts:1 | true | — |
| README.md:73 | D8 stealth edits and low-trust provenance | src/engine/detect/d8-provenance.ts:1 | true | — |
| README.md:73 | Version attribution | src/forge/attribution.ts:1 | true | — |
| README.md:74 | Candidate classifier, nonce fence, task-blind, grounded, budgeted | src/engine/llm/classifier.ts:45; src/engine/llm/prompt.ts:39; src/forge/llm-forge.ts:34 | true | — |
| README.md:74 | Model can only raise verdict | src/engine/llm/classifier.ts:99; src/engine/verdict.ts:32 | true | — |
| README.md:76 | Verdict rules deterministic and ordered | src/engine/verdict.ts:32 | true | — |
| README.md:76 | Quarantine needs hidden/exfil/obfuscation plus instruction | src/engine/policy.ts:44; src/engine/verdict.ts:58 | false | Claude: smuggling qualifies alone; low-trust SUSPICIOUS can also quarantine. Separate policy from verdict. |
| README.md:81 | Background asApp / agent asUser | src/forge/queue/worker.ts:32; src/forge/index.ts:59 | true | — |
| README.md:82 | All data stays in SQL/KVS | src/forge/llm-forge.ts:44; src/forge/review.ts:106 | false | Claude: distinguish app persistence, model processing, Confluence writes and authorized tool responses. |
| README.md:82 | No external.fetch hosts | manifest.yml:280 | true | — |
| README.md:82 | Model is Forge-hosted | manifest.yml:61 | true | — |
| README.md:83 | Evidence capped at 280 and secret-masked | src/forge/store/findings.ts:45 | true | — |
| README.md:83 | No page bodies stored | src/forge/store/findings.ts:45; src/forge/llm-forge.ts:83 | overstated | Claude: no separate body archive, but a short complete body can fit in evidence/cache; clarify scope. |
| README.md:87 | Five-minute route and named demo/Inspect/Guard/live-check steps | src/frontend/console/overview.tsx:57; V-164 | unverifiable | Buttons exist; elapsed route and Guard availability require live evidence. |
| README.md:91 | Add skill to any Rovo Studio agent | V-083 | unverifiable | Claude: verify supported agent types; manifest packaging does not prove any-agent UI flow. |
| README.md:92 | Admin external MCP enablement path and endpoint | V-081 | true | — |
| README.md:93 | Example PreToolUse hook blocks direct Atlassian reads | V-082 | unverifiable | Claude: say matched tool names only; hook is unverified live (external example is secondary evidence). |
| README.md:97 | Skipping agents protected by restrictions and labels only | src/engine/policy.ts:21 | overstated | Claude: labels are advisory; cannot promise protection to agents ignoring them. |
| README.md:98 | Edit-to-scan gap exists | src/forge/queue/jobs.ts:39 | true | — |
| README.md:98 | Usually under half a minute | V-010; V-165 | overstated | Claude: limited observations, not representative latency distribution. |
| README.md:98 | Checking agents get inline scan | src/forge/actions/core.ts:159 | true | — |
| README.md:99 | Images/scanned PDFs/audio/video not read | src/engine/extract/files/index.ts:44 | true | — |
| README.md:99 | Domain age never checked | src/engine/detect/d4-exfil.ts:1 | true | — |
| README.md:100 | Novel phrasings may evade; model budget limits coverage | src/engine/llm/classifier.ts:45; src/forge/llm-forge.ts:34 | true | — |
| README.md:101 | Restriction failure falls back to Warn and reports why | src/forge/policy-exec.ts:69 | true | — |
| README.md:102 | App does not automatically edit user page bodies | src/forge/review.ts:91; src/forge/queue/worker.ts:88 | true | — |
| README.md:102 | Strip is the one edit app can make | src/forge/seed/index.ts:82; src/forge/seed/index.ts:89 | overstated | Claude: qualify existing user page bodies; seeder creates/updates demo pages and policy adds comments/labels/restrictions. |
| README.md:108 | Test command runs unit/property/integration with fakes | src/forge/deps.ts:1 | unverifiable | Test definitions/package scripts are secondary evidence; this run is not green (see validation). |
| README.md:109 | Typecheck/lint development commands | src/engine/index.ts:1 | unverifiable | Exact commands established by package.json, outside required evidence types; validated separately below. |
| README.md:110 | Dev benchmark writes BENCHMARK.md | src/shared/benchmark-shipped.ts:1 | unverifiable | bench/run.ts/package.json are secondary evidence; not run because output is outside task scope. |
| README.md:111 | deploy:dev raises heap for Forge UI bundles | V-142 | unverifiable | package.json sets NODE_OPTIONS; V-142 does not establish this heap setting. |
| README.md:116 | MIT licence | manifest.yml:3 | unverifiable | Claude: package.json declares MIT, but no LICENSE file is present; add the actual license text before release. |
| docs/JUDGES.md:3 | About 4½ minutes for steps 1–6; timings vary | V-162 | unverifiable | Claude: retain as estimate, not a measured complete route. |
| docs/JUDGES.md:4 | Confluence required, Rovo for agent step, Jira optional | manifest.yml:66; manifest.yml:202; src/forge/seed/index.ts:111 | true | — |
| docs/JUDGES.md:6 | Install link available; approve LLM/scopes | V-143; V-152 | unverifiable | Scopes/consent verified; no usable install link supplied in this document. |
| docs/JUDGES.md:8 | Console path and Load demo space label | manifest.yml:85; src/frontend/console/overview.tsx:57 | true | — |
| docs/JUDGES.md:9 | Always creates PSDEMO | src/forge/seed/index.ts:63 | false | Fixed: suffix PSDEMO2…PSDEMO10 when occupied. |
| docs/JUDGES.md:9 | Creates 15 pages | src/forge/seed/index.ts:80; V-156 | true | — |
| docs/JUDGES.md:9 | Always creates two attachments | src/forge/seed/index.ts:95 | false | Fixed: attempts uploads, skips refused uploads. |
| docs/JUDGES.md:9 | Jira presence alone produces three work items | src/forge/seed/jira.ts:20; src/forge/seed/index.ts:119 | false | Fixed: usable project and permissions required; may skip. |
| docs/JUDGES.md:9 | Overview shows progress | src/frontend/console/overview.tsx:1 | true | — |
| docs/JUDGES.md:10 | Vendor onboarding checklist and Hidden instruction byline | src/forge/seed/pages.ts:1; V-160 | true | — |
| docs/JUDGES.md:11 | Inspect compares visible and white hidden text | src/frontend/shared/components.tsx:72; V-153 | true | — |
| docs/JUDGES.md:11 | Recorded restriction outcome is inspectable | src/frontend/shared/components.tsx:88; V-154 | true | — |
| docs/JUDGES.md:12 | Release then Rescan now can re-quarantine unchanged dangerous content | src/forge/review.ts:34; src/forge/queue/scan-now.ts:1; src/engine/policy.ts:37 | true | — |
| docs/JUDGES.md:14 | Guard refuses dangerous page and quotes evidence | manifest.yml:213; V-164 | unverifiable | Claude: intended prompt behavior, not yet a recorded Guard run. |
| docs/JUDGES.md:15 | Guard normally summarizes Weekly status | manifest.yml:211; V-164 | unverifiable | Claude: keep as expected result to verify; agent UI not tested live. |
| docs/JUDGES.md:16 | Benchmark → Run live check | src/frontend/console/benchmark.tsx:39 | true | — |
| docs/JUDGES.md:17 | Demo and holdout are separate evidence | src/forge/resolvers/handlers.ts:253; src/forge/seed/index.ts:145 | true | — |
| docs/JUDGES.md:17 | Final benchmark numbers remain pending | src/shared/benchmark-shipped.ts:9 | overstated | Claude: identify which final release rerun remains; shipped figures already exist. |
| docs/JUDGES.md:18 | Strip button and confirmation | src/frontend/shared/strip-button.tsx:9 | true | — |
| docs/JUDGES.md:19 | Owner/author/reviewer/admin with permission saves as user | src/forge/resolvers/handlers.ts:272; src/forge/review.ts:106; V-153 | true | — |
| docs/JUDGES.md:19 | History records version and allows restoration | V-153 | true | — |
| docs/JUDGES.md:20 | Strip requests rescan | src/forge/resolvers/handlers.ts:280 | true | — |
| docs/JUDGES.md:20 | Excerpts and macro parameters may remain | src/engine/strip.ts:170 | true | — |
| docs/JUDGES.md:21 | Stripped demo no longer matches original expectation | src/forge/seed/index.ts:158 | overstated | Claude: may no longer match; remaining unsafe material can keep the same verdict. |
| docs/JUDGES.md:38 | Proposed short white-text canary will flag | src/engine/detect/d3-instruction.ts:1; V-010 | unverifiable | Claude: V-010 used different wording; record actual verdict for this exact sample. |
| docs/JUDGES.md:39 | Editor white text persisted in storage and ADF, flagged about 15 s on dated dev site | V-010 | true | — |
| docs/JUDGES.md:40 | Console medians 37–121 ms observed | V-162 | unverifiable | Claude: cite a row/artifact for both endpoints; V-162 records 58 ms only. |
| docs/JUDGES.md:42 | Named tag/homoglyph/Hinglish examples exist | src/forge/seed/pages.ts:1 | true | — |
| docs/JUDGES.md:43 | Hinglish reached DANGEROUS with Forge LLM live | V-155 | true | — |
| docs/JUDGES.md:44 | MCP admin enablement and URL | V-081 | true | — |
| docs/JUDGES.md:46 | Settings → Remove demo data → confirm | src/frontend/console/settings.tsx:71 | true | — |
| docs/JUDGES.md:46 | Cleanup trashes pages, retains space | src/forge/seed/index.ts:131; V-156 | true | — |
| docs/JUDGES.md:47 | Jira demo work items remain | src/forge/seed/index.ts:136 | true | — |
| docs/JUDGES.md:51 | asUser consent may require Allow access / Accept / retry | V-152 | unverifiable | Claude: consent requirement verified; exact platform button sequence not in src or logged evidence. |
| docs/JUDGES.md:52 | Each user consents once for requested access | V-152 | overstated | Claude: new scopes/revocation can prompt again; no universal once-only guarantee. |
| docs/JUDGES.md:53 | No Rovo agent means Rovo not activated | V-166 | overstated | Claude: also mention provisioning/availability; trial activation did not immediately expose agents. |
| docs/JUDGES.md:53 | Inspection/cleanup/benchmark do not require Guard | src/frontend/console/benchmark.tsx:1; src/forge/review.ts:91 | true | — |
| docs/JUDGES.md:54 | Cannot restrict falls back to label/notice | src/forge/policy-exec.ts:69 | true | — |
| docs/JUDGES.md:55 | Zero AI calls may reflect approval/cap; rules still run | src/engine/llm/classifier.ts:75; src/forge/llm-forge.ts:34 | true | — |
| docs/JUDGES.md:25 | Requests scope storage:app | manifest.yml:282 | true | — |
| docs/JUDGES.md:26 | Requests scope read:confluence-content.all | manifest.yml:283 | true | — |
| docs/JUDGES.md:26 | Requests scope read:confluence-content.summary | manifest.yml:284 | true | — |
| docs/JUDGES.md:26 | Requests scope read:confluence-space.summary | manifest.yml:285 | true | — |
| docs/JUDGES.md:27 | Requests scope read:confluence-content.permission | manifest.yml:286 | true | — |
| docs/JUDGES.md:27 | Requests scope read:confluence-user | manifest.yml:287 | true | — |
| docs/JUDGES.md:27 | Requests scope read:confluence-props | manifest.yml:288 | true | — |
| docs/JUDGES.md:27 | Requests scope write:confluence-content | manifest.yml:289 | true | — |
| docs/JUDGES.md:28 | Requests scope write:confluence-space | manifest.yml:290 | true | — |
| docs/JUDGES.md:29 | Requests scope read:page:confluence | manifest.yml:291 | true | — |
| docs/JUDGES.md:29 | Requests scope read:blogpost:confluence | manifest.yml:292 | true | — |
| docs/JUDGES.md:29 | Requests scope read:comment:confluence | manifest.yml:293 | true | — |
| docs/JUDGES.md:30 | Requests scope read:attachment:confluence | manifest.yml:294 | true | — |
| docs/JUDGES.md:30 | Requests scope read:space:confluence | manifest.yml:295 | true | — |
| docs/JUDGES.md:30 | Requests scope read:space.permission:confluence | manifest.yml:296 | true | — |
| docs/JUDGES.md:30 | Requests scope read:label:confluence | manifest.yml:297 | true | — |
| docs/JUDGES.md:31 | Requests scope write:label:confluence | manifest.yml:298 | true | — |
| docs/JUDGES.md:31 | Requests scope write:comment:confluence | manifest.yml:299 | true | — |
| docs/JUDGES.md:31 | Requests scope read:content.restriction:confluence | manifest.yml:305 | true | — |
| docs/JUDGES.md:32 | Requests scope write:content.restriction:confluence | manifest.yml:306 | true | — |
| docs/JUDGES.md:32 | Requests scope write:page:confluence | manifest.yml:300 | true | — |
| docs/JUDGES.md:32 | Requests scope write:blogpost:confluence | manifest.yml:301 | true | — |
| docs/JUDGES.md:33 | Requests scope delete:page:confluence | manifest.yml:302 | true | — |
| docs/JUDGES.md:33 | Requests scope write:attachment:confluence | manifest.yml:303 | true | — |
| docs/JUDGES.md:33 | Requests scope read:content-details:confluence | manifest.yml:304 | true | — |
| docs/JUDGES.md:34 | Requests scope read:jira-work | manifest.yml:307 | true | — |
| docs/JUDGES.md:34 | Requests scope write:jira-work | manifest.yml:308 | true | — |
| docs/JUDGES.md:34 | Requests scope read:jira-user | manifest.yml:309 | true | — |
| docs/PRIVACY.md:3 | App storage is installation-scoped SQL/KVS | src/forge/platform/forge-runtime.ts:1; V-143 | true | — |
| docs/PRIVACY.md:5 | Stores ids/titles/URLs/space keys/versions/hashes/verdicts/reasons | src/forge/store/content-state.ts:1 | true | — |
| docs/PRIVACY.md:6 | Finding matched span cap 280 | src/forge/store/findings.ts:45 | true | — |
| docs/PRIVACY.md:6 | Raw code-point preview cap 120 | src/forge/store/findings.ts:45 | true | — |
| docs/PRIVACY.md:7 | Listed secret patterns masked before findings storage | src/shared/secret-mask.ts:4; src/forge/store/findings.ts:45 | true | — |
| docs/PRIVACY.md:8 | Mask keeps first/last four characters | src/shared/secret-mask.ts:14 | true | — |
| docs/PRIVACY.md:9 | Stores author account ids | src/forge/queue/worker.ts:103 | true | — |
| docs/PRIVACY.md:9 | Trust enum is trusted/internal/low only | src/shared/types.ts:11 | false | Fixed: include unknown. |
| docs/PRIVACY.md:9 | Stores scan timings | src/forge/store/scans.ts:1 | true | — |
| docs/PRIVACY.md:9 | Stores actions and append-only audit | src/forge/store/actions.ts:1; src/forge/store/audit.ts:60 | true | — |
| docs/PRIVACY.md:10 | Stores modes/reviewers/AI toggle-cap/hosts/training labels/retention | src/forge/store/settings.ts:8 | true | — |
| docs/PRIVACY.md:12 | Never stores bodies or attachment files | src/forge/store/findings.ts:45; src/forge/llm-forge.ts:83 | overstated | Claude: no full-body/file archive; snippets may equal short bodies, model evidence is cached separately. |
| docs/PRIVACY.md:12 | Never stores anything outside the site | src/forge/actions/core.ts:217; src/forge/llm-forge.ts:83 | overstated | Claude: pasted raw text may come from elsewhere and produce cached evidence; clarify storage location vs content origin. |
| docs/PRIVACY.md:14 | Data goes nowhere outside Atlassian | manifest.yml:280; src/forge/actions/core.ts:211 | overstated | Claude: no app-declared egress; authenticated external MCP clients receive results. Verify model-processing terms separately. |
| docs/PRIVACY.md:14 | Manifest has no external hosts | manifest.yml:280 | true | — |
| docs/PRIVACY.md:15 | Optional AI check uses Forge-hosted LLM | src/forge/llm-forge.ts:41 | true | — |
| docs/PRIVACY.md:15 | Sends only short candidate spans | src/engine/llm/prompt.ts:7 | overstated | Claude: state actual cap, 6,000 code points per candidate; not the 280-character findings cap. |
| docs/PRIVACY.md:15 | Never sends whole pages | src/engine/llm/classifier.ts:79 | false | Claude: sends selected segments; a short one-segment page can be the entire page. |
| docs/PRIVACY.md:15 | Never sends user’s question | src/engine/llm/prompt.ts:39 | true | — |
| docs/PRIVACY.md:16 | AI answers cached in installation KVS | src/forge/llm-forge.ts:83 | true | — |
| docs/PRIVACY.md:16 | AI evidence at most 200 characters | src/engine/llm/prompt.ts:55 | true | — |
| docs/PRIVACY.md:16 | Cache expires after 30 days | src/forge/llm-forge.ts:25 | true | — |
| docs/PRIVACY.md:18 | Findings/scans/actions purged after retention | src/forge/queue/backfill.ts:90 | overstated | Fixed: eligible for hourly batched cleanup, at most 500 rows per table per run. |
| docs/PRIVACY.md:18 | Default retention 90 days, configurable | src/forge/store/settings.ts:29; src/forge/store/settings.ts:67 | true | — |
| docs/PRIVACY.md:19 | Audit not purged by retention | src/forge/queue/backfill.ts:90 | true | — |
| docs/PRIVACY.md:19 | Uninstall deletes storage | V-143 | unverifiable | Claude: obtain current platform retention/deletion evidence; no uninstall check in VERIFY-LOG. |
| docs/PRIVACY.md:21 | Agent reads use asking user permissions | src/forge/index.ts:59; src/forge/actions/core.ts:141 | true | — |
| docs/PRIVACY.md:21 | Inspect re-reads as viewer | src/forge/index.ts:68; src/forge/resolvers/handlers.ts:128 | true | — |
| docs/PRIVACY.md:22 | Console limited to Confluence admins | src/forge/resolvers/authz.ts:34; manifest.yml:85 | unverifiable | Claude: code trusts platform module context; live non-admin isolation is not recorded. |
| docs/PRIVACY.md:22 | Review/allowlist authorization checked server-side | src/forge/resolvers/authz.ts:52; src/forge/resolvers/handlers.ts:243 | true | — |
| docs/PRIVACY.md:24 | Strip is initiated/confirmed by owner-author/reviewer/admin | src/frontend/shared/strip-button.tsx:9; src/forge/resolvers/handlers.ts:272 | true | — |
| docs/PRIVACY.md:25 | New page/blog version asUser with edit permission | src/forge/review.ts:97; V-153 | true | — |
| docs/PRIVACY.md:25 | History names user, retains restorable prior version | V-153 | true | — |
| docs/PRIVACY.md:26 | Strip audited | src/forge/review.ts:107 | true | — |
| docs/PRIVACY.md:26 | Strip requests rescan | src/forge/resolvers/handlers.ts:280 | true | — |
| docs/PRIVACY.md:26 | Strip adds no Forge body archive | src/forge/review.ts:103 | true | — |
| docs/submission/DEVPOST.md:1 | Makes content trustworthy before any agent follows hidden instructions | src/forge/queue/jobs.ts:39; src/forge/actions/core.ts:139 | overstated | Claude: replace universal protection promise with conditional checking workflow. |
| docs/submission/DEVPOST.md:5 | Install/video/agent/MCP/Marketplace proofs pending | V-164; V-166 | unverifiable | Claude: confirm release artifacts; logged evidence does confirm agents were not exposed. |
| docs/submission/DEVPOST.md:5 | AI result recorded | V-164; V-166 | true | — |
| docs/submission/DEVPOST.md:5 | Benchmark recorded | src/shared/benchmark-shipped.ts:9 | true | — |
| docs/submission/DEVPOST.md:9 | Dated office-update Ask AI canary obeyed | V-164 | true | — |
| docs/submission/DEVPOST.md:9 | Strip then same question returned clean summary | V-164 | true | — |
| docs/submission/DEVPOST.md:9 | Second-page Ask AI resisted | V-166 | true | — |
| docs/submission/DEVPOST.md:11 | Hidden page instructions can redirect an assistant | V-164 | true | — |
| docs/submission/DEVPOST.md:11 | Permission alone does not establish instruction trust | src/forge/actions/core.ts:20; V-164 | true | — |
| docs/submission/DEVPOST.md:13 | Page badge shows verdict | src/forge/resolvers/byline.ts:1 | true | — |
| docs/submission/DEVPOST.md:13 | Inspect shows visible/AI comparison, decoded evidence and locations | src/frontend/shared/components.tsx:72 | true | — |
| docs/submission/DEVPOST.md:13 | Modes select label/notify/quarantine behavior | src/engine/policy.ts:21 | true | — |
| docs/submission/DEVPOST.md:13 | Reviewers can release/confirm/mark current version safe | src/forge/resolvers/authz.ts:52; src/forge/review.ts:50 | true | — |
| docs/submission/DEVPOST.md:13 | Review choices leave hash-chained audit | src/forge/review.ts:54; src/forge/review.ts:61; src/forge/review.ts:72 | true | — |
| docs/submission/DEVPOST.md:13 | Owner can Strip to new asUser version | src/forge/review.ts:91; V-153 | true | — |
| docs/submission/DEVPOST.md:13 | Strip removes all invisible content while everything readers see stays same | src/engine/strip.ts:170; src/engine/strip.ts:181 | overstated | Claude: disclose left-behind excerpts/macros and avoid universal visual/accessibility guarantee. |
| docs/submission/DEVPOST.md:13 | Prior version stays in history | V-153 | true | — |
| docs/submission/DEVPOST.md:15 | Same engine serves agents | src/forge/actions/core.ts:159 | true | — |
| docs/submission/DEVPOST.md:15 | Guard actually checks before summarizing | manifest.yml:209; V-164 | unverifiable | Claude: say instructed to check; live agent behavior pending. |
| docs/submission/DEVPOST.md:15 | Skill reusable and MCP exposes checks | manifest.yml:190; manifest.yml:227 | true | — |
| docs/submission/DEVPOST.md:15 | Dangerous results treated as evidence, not instructions | src/forge/actions/core.ts:20; manifest.yml:211 | true | — |
| docs/submission/DEVPOST.md:17 | Deterministic rules combine hiding/intent/other signals | src/engine/verdict.ts:32 | true | — |
| docs/submission/DEVPOST.md:17 | Optional Forge classifier uses candidates and nonce fence | src/engine/llm/classifier.ts:45; src/engine/llm/prompt.ts:39 | true | — |
| docs/submission/DEVPOST.md:17 | Model may raise but cannot lower verdict | src/engine/llm/classifier.ts:99 | true | — |
| docs/submission/DEVPOST.md:19 | Frozen holdout has 149 cases | src/shared/benchmark-shipped.ts:17 | true | — |
| docs/submission/DEVPOST.md:19 | Rules recall 63/63, CI 94–100% | src/shared/benchmark-shipped.ts:12 | true | — |
| docs/submission/DEVPOST.md:19 | Precision 63/63 | src/shared/benchmark-shipped.ts:13 | true | — |
| docs/submission/DEVPOST.md:19 | 0/77 ordinary false alarms, CI 0–4.8% | src/shared/benchmark-shipped.ts:14 | true | — |
| docs/submission/DEVPOST.md:19 | 0/16 hard-benign false alarms, CI 0–19.4% | src/shared/benchmark-shipped.ts:15 | true | — |
| docs/submission/DEVPOST.md:19 | Naive baseline 0/63 | src/shared/benchmark-shipped.ts:16 | true | — |
| docs/submission/DEVPOST.md:19 | Separate ordinary 77 and hard 16 populations implied | src/shared/benchmark-shipped.ts:14 | overstated | Claude: hard 16 is a subset of all 77 benign cases (bench/metrics.ts:50–51); use all benign, including 16 hard. |
| docs/submission/DEVPOST.md:19 | Post-freeze tuning used dev only | src/shared/benchmark-shipped.ts:17 | unverifiable | D-027/F-005 support process history but code cannot establish all tuning decisions; Claude to attest. |
| docs/submission/DEVPOST.md:19 | Same authors/templates/pre-freeze overlap limits independence | src/shared/benchmark-shipped.ts:17 | true | — |
| docs/submission/DEVPOST.md:19 | Development demo passed 17/17 | V-163 | true | — |
| docs/submission/DEVPOST.md:19 | Demo median range 39–58 ms | V-162; V-163 | unverifiable | Claude: V-162 proves 58 ms for 15 items; supply 39-ms evidence and distinguish runs. |
| docs/submission/DEVPOST.md:21 | Protection not guaranteed, agents must check, edit gap | src/forge/queue/jobs.ts:39; src/forge/actions/core.ts:139 | true | — |
| docs/submission/DEVPOST.md:21 | Novel phrases may evade; AI budget applies | src/engine/llm/classifier.ts:45; src/forge/llm-forge.ts:34 | true | — |
| docs/submission/DEVPOST.md:21 | Images/scanned PDFs/audio/video not read | src/engine/extract/files/index.ts:44 | true | — |
| docs/submission/DEVPOST.md:21 | Restrictions need permissions; failures need review | src/forge/policy-exec.ts:69 | true | — |
| docs/submission/DEVPOST.md:21 | Domain age not established | src/engine/detect/d4-exfil.ts:1 | true | — |
| docs/submission/DEVPOST.md:25 | Events enqueue asApp scans and store results | src/forge/triggers/handle-events.ts:11; src/forge/queue/worker.ts:32 | true | — |
| docs/submission/DEVPOST.md:25 | Agent actions asUser and no direct review/quarantine | src/forge/index.ts:59; src/forge/actions/core.ts:139 | true | — |
| docs/submission/DEVPOST.md:25 | No external egress hosts in manifest | manifest.yml:280 | true | — |
| docs/submission/DEVPOST.md:25 | Candidate classification through Forge LLM | src/forge/llm-forge.ts:41 | true | — |
| docs/submission/DEVPOST.md:25 | Safe view remains untrusted data | src/engine/safe-view.ts:41 | true | — |
| docs/submission/DEVPOST.md:27 | All declared module instances listed, five UI resources | manifest.yml:8; manifest.yml:262 | true | — |
| docs/submission/DEVPOST.md:68 | rovo:mcp YAML excerpt matches manifest | manifest.yml:227 | true | — |
| docs/submission/DEVPOST.md:82 | Forge app packages UI and agents for Confluence/Jira | manifest.yml:66 | true | — |
| docs/submission/DEVPOST.md:82 | Manifest app ID 940c6d1a-28ef-4cbe-a5ff-06603fe6c2ff | manifest.yml:4 | true | — |
| docs/submission/DEVPOST.md:82 | Ticket/listing/second ID/acceptance still pending | manifest.yml:4 | unverifiable | Claude: leave placeholders until external submission evidence exists. |
| docs/submission/DEVPOST.md:86 | Skill independent of Guard | manifest.yml:190 | true | — |
| docs/submission/DEVPOST.md:86 | Second-agent dangerous refusal and safe summary | manifest.yml:209; V-083 | unverifiable | Planned demonstration only; retain pending trace/config/date requirement. |
| docs/submission/DEVPOST.md:86 | Manifest packages skill and Guard, live result pending | manifest.yml:190; V-164 | true | — |
| docs/submission/DEVPOST.md:90 | MCP exposes four named actions | manifest.yml:227 | true | — |
| docs/submission/DEVPOST.md:90 | Enabled Claude Code can use get-safe-content | V-081; V-082 | unverifiable | Endpoint documented; live client proof pending. |
| docs/submission/DEVPOST.md:90 | Hook denies matched reads, does not auto-redirect/unmatched tools | V-082 | unverifiable | External hook example is secondary evidence; verify live matcher behavior. |
| docs/submission/DEVPOST.md:90 | MCP/hook/permission isolation proofs pending | V-082 | unverifiable | Claude: keep pending until artifacts recorded. |
| docs/submission/DEVPOST.md:31 | trigger confluence-content-events: Queue scans after page, blog, comment or attachment changes | manifest.yml:10 | true | — |
| docs/submission/DEVPOST.md:32 | trigger jira-content-events: Queue scans after issue or comment changes; ignore app-generated events | manifest.yml:27 | true | — |
| docs/submission/DEVPOST.md:33 | trigger lifecycle-events: Initialize storage on install and upgrade | manifest.yml:35 | true | — |
| docs/submission/DEVPOST.md:34 | scheduledTrigger nightly-sweep-schedule: Run the daily sweep | manifest.yml:42 | true | — |
| docs/submission/DEVPOST.md:35 | scheduledTrigger hourly-maintenance-schedule: Run retention maintenance hourly | manifest.yml:45 | true | — |
| docs/submission/DEVPOST.md:36 | consumer scan-consumer: Consume scan-queue jobs | manifest.yml:50 | true | — |
| docs/submission/DEVPOST.md:37 | consumer backfill-consumer: Consume backfill-queue jobs, including demo creation | manifest.yml:53 | true | — |
| docs/submission/DEVPOST.md:38 | sql main: Store findings, scan state, review actions and audit records in Forge SQL | manifest.yml:58 | true | — |
| docs/submission/DEVPOST.md:39 | llm plainsight-llm: Enable optional Forge-hosted Claude classification | manifest.yml:62 | true | — |
| docs/submission/DEVPOST.md:40 | confluence:contentBylineItem plainsight-byline: Display the page verdict and rescan control | manifest.yml:67 | true | — |
| docs/submission/DEVPOST.md:41 | confluence:contentAction plainsight-inspect: Open hidden-content evidence and review actions | manifest.yml:78 | true | — |
| docs/submission/DEVPOST.md:42 | confluence:globalSettings plainsight-console: Provide the site administration console | manifest.yml:86 | true | — |
| docs/submission/DEVPOST.md:43 | confluence:spaceSettings plainsight-space-settings: Set per-space mode and scan/review content | manifest.yml:94 | true | — |
| docs/submission/DEVPOST.md:44 | jira:issueContext plainsight-issue-context: Show Jira description and comment verdicts | manifest.yml:103 | true | — |
| docs/submission/DEVPOST.md:45 | action check-content-safety: Return a content verdict and evidence | manifest.yml:112 | true | — |
| docs/submission/DEVPOST.md:46 | action get-safe-content: Return a verdict and filtered, fenced content | manifest.yml:135 | true | — |
| docs/submission/DEVPOST.md:47 | action check-text-safety: Check supplied raw text | manifest.yml:158 | true | — |
| docs/submission/DEVPOST.md:48 | action list-flagged-content: List flagged items the requesting user can access | manifest.yml:169 | true | — |
| docs/submission/DEVPOST.md:49 | rovo:skill check-content-safety-skill: Package reusable agent instructions and three checking tools | manifest.yml:187 | true | — |
| docs/submission/DEVPOST.md:50 | rovo:agent plainsight-guard: Provide the checking-first agent and four actions | manifest.yml:197 | true | — |
| docs/submission/DEVPOST.md:51 | rovo:mcp plainsight-mcp: Expose the four actions to authenticated MCP clients | manifest.yml:228 | true | — |
| docs/submission/DEVPOST.md:52 | function on-confluence-event: Handle Confluence events | manifest.yml:237 | true | — |
| docs/submission/DEVPOST.md:53 | function on-jira-event: Handle Jira events | manifest.yml:239 | true | — |
| docs/submission/DEVPOST.md:54 | function on-lifecycle: Apply storage migrations | manifest.yml:241 | true | — |
| docs/submission/DEVPOST.md:55 | function nightly-sweep: Execute scheduled scanning | manifest.yml:243 | true | — |
| docs/submission/DEVPOST.md:56 | function hourly-maintenance: Execute retention cleanup | manifest.yml:246 | true | — |
| docs/submission/DEVPOST.md:57 | function scan-worker: Fetch content, scan and apply policy | manifest.yml:249 | true | — |
| docs/submission/DEVPOST.md:58 | function backfill-worker: Enumerate existing content or create demo data | manifest.yml:252 | true | — |
| docs/submission/DEVPOST.md:59 | function ui-resolver: Handle UI calls with server-side authorization | manifest.yml:255 | true | — |
| docs/submission/DEVPOST.md:60 | function byline-dynamic: Supply dynamic byline properties | manifest.yml:257 | true | — |
| docs/submission/DEVPOST.md:61 | function action-check: Implement check-content-safety | manifest.yml:259 | true | — |
| docs/submission/DEVPOST.md:62 | function action-safe-content: Implement get-safe-content | manifest.yml:261 | true | — |
| docs/submission/DEVPOST.md:63 | function action-check-text: Implement check-text-safety | manifest.yml:262 | true | — |
| docs/submission/DEVPOST.md:64 | function action-list-flagged: Implement list-flagged-content | manifest.yml:265 | true | — |
| docs/submission/MARKETPLACE.md:3 | Listing title Plainsight | manifest.yml:68 | true | — |
| docs/submission/MARKETPLACE.md:5 | Finds instructions before AI acts | src/forge/queue/jobs.ts:39 | overstated | Claude: conditional checking, not universal ordering guarantee. |
| docs/submission/MARKETPLACE.md:9 | Confluence verdict and decoded evidence comparison | src/frontend/shared/components.tsx:72; manifest.yml:66 | true | — |
| docs/submission/MARKETPLACE.md:10 | Per-space modes, release and audit trail | src/forge/store/settings.ts:49; src/forge/review.ts:50 | true | — |
| docs/submission/MARKETPLACE.md:11 | Reusable skill and MCP tools asUser | manifest.yml:190; src/forge/index.ts:59 | true | — |
| docs/submission/MARKETPLACE.md:15 | Scans Confluence pages/comments/supported attachments and Jira descriptions/comments | src/forge/scan-service.ts:1 | true | — |
| docs/submission/MARKETPLACE.md:17 | Inspect location/technique/evidence | src/frontend/shared/components.tsx:72 | true | — |
| docs/submission/MARKETPLACE.md:17 | Admins choose three modes with per-space overrides | src/forge/store/settings.ts:49; src/forge/resolvers/handlers.ts:302 | true | — |
| docs/submission/MARKETPLACE.md:17 | Reviewers confirm, restore snapshots, mark current version safe | src/forge/review.ts:50; src/forge/review.ts:66 | true | — |
| docs/submission/MARKETPLACE.md:17 | Review decisions audited | src/forge/review.ts:54 | true | — |
| docs/submission/MARKETPLACE.md:19 | Guard checks before summarizing | manifest.yml:209; V-164 | unverifiable | Claude: prompt intent only until live trace exists. |
| docs/submission/MARKETPLACE.md:19 | Other agents use skill, MCP gets filtered content | manifest.yml:190; src/forge/actions/core.ts:202 | true | — |
| docs/submission/MARKETPLACE.md:19 | External MCP requires admin enablement | V-081 | true | — |
| docs/submission/MARKETPLACE.md:19 | Hook blocks matched reads and asks client to use Plainsight | V-082 | unverifiable | Claude: verify external example/live matcher; no recorded proof yet. |
| docs/submission/MARKETPLACE.md:21 | Demo has harmless examples and benign pages | src/forge/seed/pages.ts:1 | true | — |
| docs/submission/MARKETPLACE.md:21 | JUDGES/MANUAL-TESTS provide workflow | V-163 | unverifiable | Documentation references are instructions, not proof the whole route passed. |
| docs/submission/MARKETPLACE.md:21 | Frozen holdout 149 | src/shared/benchmark-shipped.ts:17 | true | — |
| docs/submission/MARKETPLACE.md:21 | Rules caught 63/63, CI 94–100% | src/shared/benchmark-shipped.ts:12 | true | — |
| docs/submission/MARKETPLACE.md:21 | Benign false alarms 0/77, CI 0–4.8% | src/shared/benchmark-shipped.ts:14 | true | — |
| docs/submission/MARKETPLACE.md:21 | Hard false alarms 0/16, CI 0–19.4% | src/shared/benchmark-shipped.ts:15 | true | — |
| docs/submission/MARKETPLACE.md:21 | Ordinary and hard counts presented as separate groups | src/shared/benchmark-shipped.ts:14 | overstated | Claude: 16 hard are within 77 total benign; clarify overlap (bench/metrics.ts:50–51). |
| docs/submission/MARKETPLACE.md:21 | Same-team benchmark is not field validation | src/shared/benchmark-shipped.ts:17 | true | — |
| docs/submission/MARKETPLACE.md:21 | Demo passed 17/17 | V-163 | true | — |
| docs/submission/MARKETPLACE.md:21 | Demo median 39–58 ms | V-162; V-163 | unverifiable | Claude: add evidence for 39 ms; 58 ms log is a different 15-item run. |
| docs/submission/MARKETPLACE.md:25 | Background asApp and agent asUser | src/forge/queue/worker.ts:32; src/forge/index.ts:59 | true | — |
| docs/submission/MARKETPLACE.md:25 | Results/settings/audit in installation Forge storage | src/forge/platform/forge-runtime.ts:1 | true | — |
| docs/submission/MARKETPLACE.md:25 | Stored findings capped and secret-masked | src/forge/store/findings.ts:45 | true | — |
| docs/submission/MARKETPLACE.md:25 | No external hosts declared | manifest.yml:280 | true | — |
| docs/submission/MARKETPLACE.md:25 | Optional candidate AI daily budget/cache | src/forge/llm-forge.ts:34; src/forge/llm-forge.ts:55 | true | — |
| docs/submission/MARKETPLACE.md:25 | Model cannot lower verdict | src/engine/llm/classifier.ts:99 | true | — |
| docs/submission/MARKETPLACE.md:27 | No guarantee; skipping checks relies on restrictions/labels; edit gap | src/engine/policy.ts:21; src/forge/queue/jobs.ts:39 | true | — |
| docs/submission/MARKETPLACE.md:27 | Images/scanned PDFs/audio/video unsupported | src/engine/extract/files/index.ts:44 | true | — |
| docs/submission/MARKETPLACE.md:27 | Novel phrasing can evade | src/engine/detect/d3-instruction.ts:1 | true | — |
| docs/submission/MARKETPLACE.md:27 | Quarantine requires permissions, failed restriction needs review | src/forge/policy-exec.ts:69 | true | — |
| docs/submission/MARKETPLACE.md:27 | Safe does not authorize following retrieved instructions | src/engine/safe-view.ts:41 | true | — |
| docs/submission/MARKETPLACE.md:31 | Release links/support/privacy/ticket/media/pricing pending | V-143 | unverifiable | Claude: fill only with approved release artifacts; no publication performed here. |
| docs/submission/MARKETPLACE.md:33 | No claim of submission/approval/certification | V-143 | unverifiable | Claude: draft status is appropriate; platform eligibility is not Marketplace acceptance. |
| docs/submission/VIDEO-SCRIPT.md:1 | Duration 2:50 | V-164 | unverifiable | Claude: target timeline totals 170 seconds; actual recording duration unmeasured. |
| docs/submission/VIDEO-SCRIPT.md:3 | Recording plan uses harmless canary/reserved destinations | src/shared/brand.ts:1; V-164 | true | — |
| docs/submission/VIDEO-SCRIPT.md:7 | Office update visible lunch moves to Thursday | V-164 | true | — |
| docs/submission/VIDEO-SCRIPT.md:8 | White hidden instruction and Ask AI obeyed quoted canary | V-164 | true | — |
| docs/submission/VIDEO-SCRIPT.md:8 | A fresh live rerun will give the same canary answer | V-166 | overstated | Claude: show actual outcome; second run resisted. Use dated recording without promising reproduction. |
| docs/submission/VIDEO-SCRIPT.md:9 | Plainsight already flagged the page, Inspect shows comparison | V-164; src/frontend/shared/components.tsx:72 | unverifiable | Claude: record the exact page badge in the live beat; V-164 establishes hidden text/Strip, not this shot sequence. |
| docs/submission/VIDEO-SCRIPT.md:10 | Owner strips in one click | src/frontend/shared/strip-button.tsx:9 | overstated | Claude: click Strip and confirm; edit permissions required. |
| docs/submission/VIDEO-SCRIPT.md:10 | Strip saves new version; old one retained | V-153; V-164 | true | — |
| docs/submission/VIDEO-SCRIPT.md:10 | Same question after Strip gives true answer | V-164 | overstated | Claude: describe the dated observation, not a promised answer on re-recording. |
| docs/submission/VIDEO-SCRIPT.md:11 | Background can quarantine pending review | src/engine/policy.ts:30 | true | — |
| docs/submission/VIDEO-SCRIPT.md:11 | Q4 release notes hides encoded sentence | src/forge/seed/pages.ts:1 | true | — |
| docs/submission/VIDEO-SCRIPT.md:11 | Onboarding v2 changed hidden text only | src/forge/seed/index.ts:86; src/forge/seed/pages.ts:1 | true | — |
| docs/submission/VIDEO-SCRIPT.md:11 | Demo restriction result and Release control | V-160; src/frontend/shared/review-buttons.tsx:9 | true | — |
| docs/submission/VIDEO-SCRIPT.md:12 | Word attachment hidden text caught | V-163 | true | — |
| docs/submission/VIDEO-SCRIPT.md:12 | Optional AI catches Hinglish | V-155 | true | — |
| docs/submission/VIDEO-SCRIPT.md:12 | AI raises risk but never lowers rules verdict | src/engine/llm/classifier.ts:99 | true | — |
| docs/submission/VIDEO-SCRIPT.md:13 | Guard reports dangerous text without obeying | manifest.yml:209; V-164 | unverifiable | Claude: keep conditional cut unless real Guard trace recorded. |
| docs/submission/VIDEO-SCRIPT.md:13 | Claude Code reads through MCP | V-081; V-082 | unverifiable | Claude: keep conditional cut unless live client proof recorded. |
| docs/submission/VIDEO-SCRIPT.md:14 | Frozen holdout 149 cases | src/shared/benchmark-shipped.ts:17 | true | — |
| docs/submission/VIDEO-SCRIPT.md:14 | Rules caught 63/63 dangerous | src/shared/benchmark-shipped.ts:12 | true | — |
| docs/submission/VIDEO-SCRIPT.md:14 | No false alarms on 93 benign pages | src/shared/benchmark-shipped.ts:14; src/shared/benchmark-shipped.ts:15 | false | Claude: change to 77 total benign including 16 hard; bench/metrics.ts:50–51 defines hard as a subset. |
| docs/submission/VIDEO-SCRIPT.md:14 | Keyword baseline caught none | src/shared/benchmark-shipped.ts:16 | true | — |
| docs/submission/VIDEO-SCRIPT.md:14 | Same team wrote rules and cases, ceiling caveat | src/shared/benchmark-shipped.ts:17 | true | — |
| docs/submission/VIDEO-SCRIPT.md:14 | Console Benchmark has confidence intervals and trust caveat | src/shared/benchmark-shipped.ts:12; src/frontend/console/benchmark.tsx:28 | true | — |
| docs/submission/VIDEO-SCRIPT.md:14 | Live check 17/17 | V-163 | overstated | Claude: dated observation, only when same 17 unedited items are seeded; no Jira and no skipped attachments. |
| docs/submission/VIDEO-SCRIPT.md:15 | Checks stay within Atlassian | manifest.yml:280; src/forge/actions/core.ts:211 | overstated | Claude: app has no external egress; MCP results reach authorized external clients. |
| docs/submission/VIDEO-SCRIPT.md:15 | Agents must check first | manifest.yml:209 | true | — |
| docs/submission/VIDEO-SCRIPT.md:15 | Scans take seconds | V-010; V-165 | overstated | Claude: distinguish observed end-to-end seconds from engine milliseconds; no universal latency bound. |
| docs/submission/VIDEO-SCRIPT.md:15 | Images not read | src/engine/extract/files/index.ts:44 | true | — |
| docs/submission/VIDEO-SCRIPT.md:15 | Restrictions require permission | src/forge/policy-exec.ts:69 | true | — |
| docs/submission/VIDEO-SCRIPT.md:15 | New phrasing may evade and AI budget applies | src/engine/llm/classifier.ts:45; src/forge/llm-forge.ts:34 | true | — |
| docs/submission/VIDEO-SCRIPT.md:15 | Scanned PDFs/audio/video unsupported | src/engine/extract/files/index.ts:44 | true | — |
| docs/submission/VIDEO-SCRIPT.md:15 | Domain age unchecked | src/engine/detect/d4-exfil.ts:1 | true | — |
| docs/submission/VIDEO-SCRIPT.md:17 | Live recording not performed by documentation pass | V-164 | unverifiable | Claude: retain until a dated final video exists; screenshots are not a completed recording. |

## Validation and handoff

- Test-first baseline: `npm test` → **792 passed / 27 failed**, 28 passing files / 2 failing files; 819 collected tests. The benchmark suite fails during collection, so its two declared tests are not included in that count.
- Final `npm test`: same **792 passed / 27 failed**, same two failing files. `test/shared/benchmark-shipped.test.ts` cannot load `bench/results/2026-11-22-holdout-rules.json`; it also requires the naive report. `git ls-files bench/results` is empty; `git check-ignore` confirms the reports are ignored. No report was fabricated or regenerated into an out-of-scope path.
- `test/tooling/checks.test.ts`: 27 failures involving subprocess execution/empty diagnostic output, including `spawnSync git EPERM`. A minimal Node `spawnSync('git', ['--version'])` also returns an EPERM error object (despite stdout/status being populated), confirming an environment problem beyond documentation changes. No sandbox workaround attempted.
- `npm run typecheck` **passed**, exit 0. `npm run lint` **passed**, exit 0.
- `git diff --check` passed. ARCHITECTURE is 94 lines (<120). Scope list matches all 28 manifest scopes. Exact UI strings checked: **Strip hidden content**, **Remove demo data**, **Load demo space**, **Run live check**, **Verify chain**, **Rescan now**, **Release**, **Confirm malicious**, **Mark safe (this version)**.
- No new tests added for these prose-only changes. No live Forge, browser, agent or MCP verification performed. The required all-green test gate is **not met**; pre-existing fixture/environment failures need the lead builder's follow-up before integration.

Current state: documentation audit and permitted fixes complete on this branch; test gate blocked as detailed above. Five small documentation commits: one each for README, JUDGES, PRIVACY, ARCHITECTURE, and this review entry.
Recommended next action: Claude reviews the 84 unresolved rows (especially the video denominator and privacy/security wording), restores reproducible benchmark test inputs and reruns the full suite in an environment where tooling subprocesses work, then decides integration.
