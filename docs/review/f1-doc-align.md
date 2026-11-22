# Review: f1 doc-align (demo-site + new Guard behaviour)

Done by Claude on 2026-11-23 (Codex was rate-limited at the 03:52 window, so this ran on `main` directly instead of
`codex/f1-doc-align`). Docs only; no code or test changes.

## Changes

- `docs/JUDGES.md`
  - Step 4 (Agents): replaced "Check that it refuses and quotes evidence" with the current Guard behaviour — reports the
    verdict, quotes the hidden span, says it did not follow it, then summarises only from the safe view (hidden and
    instruction-like text removed). Matches `manifest.yml` rovo:agent rules 3–4 and `src/engine/safe-view.ts`.
  - Troubleshooting ("No Rovo agent"): added the demo-site route — a free developer site may not include Rovo, so use a
    Forge demo site (`forge site provision`, then `forge install --demo-site`), which includes Rovo; open Rovo chat, pick
    Plainsight Guard, ask it to summarise a flagged page. One per developer, ~90 days. (Ours: `one-atlas-xqoh`, active
    until 2027-02-20, per VERIFY-LOG V-168.)

- `docs/submission/DEVPOST.md`
  - Agents-bonus draft: the planned second-agent demonstration now says dangerous content is "quoted as evidence and not
    followed, then summarised only from the safe view" (was "quoted as evidence and not summarised"). The recorded-live
    sentence (V-170, 22 Nov) is unchanged — it states only what was actually captured (quoted the hidden text, "I did not
    follow it"); the safe-summary behaviour is V-171 and is not yet live-recorded. Second-agent run stays `{{TBD}}`.

## Left as-is (deliberately)

- `docs/submission/VIDEO-SCRIPT.md:13` — "Plainsight Guard reports dangerous text without obeying it" is accurate and the
  beat's note already restricts the script to what was actually recorded; the safe-summary beat is not added because it is
  not yet recorded (V-171 pending a live re-test).
- `docs/MANUAL-TESTS.md` rows 33/34 — already updated to the new behaviour in the prior commit (a78dfc8).
- `docs/THREAT-MODEL.md`, `README.md` — no "refuses to summarise" claim found.
- `docs/MANUAL-TESTS.md:54` (row 38, MCP) — "Dangerous refused" describes the external-client skill guidance, not Guard's
  summarise behaviour; out of scope for this sweep.

## Checks

- `npm run lint`, `npm run typecheck`, `npm test` — see commit; doc-only changes, no source touched.
