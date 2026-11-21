# Verify log

Each `⚠ VERIFY` item from the build plan: what was tried, the raw response shape, the answer, and the date.
Sanitized raw responses go in `test/fixtures/api/`. Status: `open` · `answered` · `blocked (reason)`.

| # | Item (plan §) | Spike | Status | Date | Answer / evidence |
|---|---|---|---|---|---|
| V-000 | `forge lint` runs offline | setup | blocked (needs `forge login`) | 2026-11-21 | Forge CLI 14.2.0: `forge lint` → `Error: UserNotFoundError`. Lint needs a logged-in CLI. CLI 15.1.0 is available. See HUMAN-TODO H-01. |

The full item list (one row per ⚠ marker, grouped by spike) is added at the start of Phase 0.
