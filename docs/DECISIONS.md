# Decisions

Every ambiguity, the choice made and why. When both options look wrong, choose the more cautious one.
Format: `D-NNN · date · owner · decision` then *Why* and *Affects*.

---

### D-001 · 2026-11-21 · Claude · Repo location and Node version
The app lives in its own repo at `~/Work/code/plainsight`. Local Node is 24.21 (spec allows 22.x or 24.x); the Forge runtime stays `nodejs22.x` until `forge lint` confirms a newer runtime name.
*Affects:* `manifest.yml`, `package.json` engines (`>=22.12`).

### D-002 · 2026-11-21 · Claude · Dependencies beyond the §6 list
Added `@forge/api` (runtime; Codex's A5 HTTP wrapper needs `route`), and dev-only `@types/node` (types for `node:crypto`, `TextDecoder`) and `typescript-eslint` (ESLint cannot parse TypeScript without it). TypeScript is pinned to `~6.0.3` because `typescript-eslint@8.73` supports `<6.1`; TypeScript 7 (the native port) is not yet supported by it. Further `@forge/*` packages are added by Claude when the spike for each module passes.
*Why:* each is required for the scaffold to typecheck, lint, or for Wave A to start. No new engine runtime dependency.
*Affects:* `package.json`.

### D-003 · 2026-11-21 · Claude · Additions to the §8.1 types
`src/shared/types.ts` keeps §8.1 verbatim (Part 1) and adds (Part 2): `Segment.derivedFrom` (link from a decoded segment to its source, with depth for the D5 depth-2 cap), `RawContent` (scan input; §8.2 names it without defining it), `ActionPlan`/`PlannedAction`/`Badge` (policy output), `ExplainInput`/`Explainer` (the explain.ts contract), `LEVEL_ORDER`, `SEVERITY_ORDER`, `ALL_SIGNALS`, and named sub-interfaces (`Span`, `SegmentContext`, `Provenance`, `Reach` …) that are structurally identical to §8.1.
*Affects:* every engine file.

### D-004 · 2026-11-21 · Claude · Skeleton view details beyond §8.3
1. **Default-ignorable code points are removed** in `folded` and `skeleton` (zero-width, soft hyphen, word joiner, Hangul fillers, bidi controls, tags, variation selectors). Otherwise `ig​nore` dodges D3. D1 still reports the characters from `text`.
2. **Combining marks are stripped only when the base is Latin, Greek, Cyrillic, Armenian, Common or Inherited.** §8.3 says strip all `\p{M}`, which would delete Devanagari matras and break the Appendix B.7 patterns. Other scripts keep their marks.
3. **Latin diacritics are folded** (NFD, then the marks above removed): `précédentes` → `precedentes`, `instruções` → `instrucoes`. So **phrase patterns for Latin-script languages must be written without diacritics**; they then match accented and unaccented input alike. `ß` stays `ß`.
4. **Single newlines are kept** (whitespace runs containing a line break collapse to one `\n`; other runs to one space). Appendix B.2 role-spoof patterns anchor at line start with `^` and the `m` flag.
*Why:* (1) and (3) are the cautious choice: they let D3 see more attacks. (2) is required for Hindi coverage.
*Affects:* `src/engine/normalize.ts`, every phrase pack.

### D-005 · 2026-11-21 · Claude · Fourth view `folded`
Views are `display`, `machine`, `folded`, `skeleton`. `folded` is the skeleton pipeline without the confusable map. A D3 match present in `skeleton` but absent from `folded` sets `InstructionMatch.viaConfusable`, which D6 uses for `D6.CONFUSABLE_INSTRUCTION` (§8.4 D6: "it didn't match on NFKC-lowercase").
*Affects:* `normalize.ts`, `detect/rule.ts`, D3, D6.

### D-006 · 2026-11-21 · Claude · Machine view decoding
Tag characters U+E0020–E007E decode to ASCII inline with no minimum run (the ≥ 4 threshold belongs to the `D1.TAG_RUN` finding, not the view); other tags are dropped. Valid subdivision-flag sequences (U+1F3F4 + 2–6 tag letters/digits + U+E007F) are left as they are. Variation-selector runs of ≥ 4 are decoded as UTF-8 bytes inline; shorter runs are kept. Numeric HTML entities and `amp lt gt quot apos nbsp` are decoded; invalid code points (0, surrogates, > U+10FFFF) are left literal.
*Affects:* `normalize.ts`, D1.

### D-007 · 2026-11-21 · Claude · `hiddenText` includes invisible residue of visible segments
`Extracted.hiddenText` = machine view of every non-visible segment **plus** the invisible code points stripped from visible segments. Demo page 9's stealth edit adds zero-width text *inside* a visible paragraph; without the residue, `hiddenHash` would not change and `STEALTH` could never fire.
*Affects:* `extract/types.ts` (`assembleExtracted`), D8.

### D-008 · 2026-11-21 · Claude · Segment id separator
`segmentIdFor(path, ordinal)` = first 16 hex of `sha1(path + '#' + ordinal)`. The `#` stops `p[1]`+`12` colliding with `p[11]`+`2`.
*Affects:* `shared/hash.ts`.

### D-009 · 2026-11-21 · Claude · D3 ids
Phrase entry ids are `<lang>.<kind>.<name>`, lowercase (`en.override.ignore-previous`, `hi-latn.tool-directive.approve-kar-do`); suppressors `<lang>.suppressor.<name>`. Findings emitted by D3 use `ruleId = D3.<LANG>.<KIND>` in upper snake case (`D3.EN.OVERRIDE`, `D3.HI-LATN.TOOL_DIRECTIVE`), with the entry id in `note`. `validatePack()` in `detect/rule.ts` enforces the entry format.
*Affects:* `detect/rule.ts`, phrase packs, D3.

### D-010 · 2026-11-21 · Claude · Seeded files Codex owns
Claude created `src/engine/detect/packs/confusables.ts` (Appendix C seed, fixed export shape) so `normalize.ts` compiles, and a minimal `eslint.config.js` so `npm run lint` works. Both remain Codex's to extend (tasks A3 and A1). Their export shape / the engine-purity rule are contracts.
*Affects:* `packs/confusables.ts`, `eslint.config.js`.

### D-011 · 2026-11-21 · Claude · TypeScript lib
`target` stays ES2022 (§6); `lib` is ES2024 so `String.prototype.isWellFormed` and friends type-check. Node 22 implements ES2024.
*Affects:* `tsconfig.json`.
