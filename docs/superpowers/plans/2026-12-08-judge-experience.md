# Judge experience and UI polish Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A judge goes from install to "wow" in about 3 minutes, guided by the app itself, on a cleaner console.

**Architecture:** `getOverview` gains a small `guide` block (demo space, key page link, last live check). A pure
function turns it into four guide steps that a new Overview card renders. Tables get readable space labels and fixed
column widths. A town-hall hidden-fact page joins the demo seeder. Then a live audit of byline, Inspect, space settings
and the Jira panel drives a second round of small fixes.

**Tech Stack:** Forge UI Kit (`@forge/react`), TypeScript, Vitest (`npm test`), Forge CLI.

**Spec:** `docs/superpowers/specs/2026-12-08-demo-videos-judge-experience-design.md` (track 1, J1–J7). The video
pipeline (track 2) gets its own plan after the scripts are drafted. J6 (production deploy, sharing, install on
camera) and the README video hero (J7) belong to that plan: they happen right before and after recording.

## Global Constraints

- UI Kit only (`render: native`): Atlaskit components, `xcss`, no custom CSS or HTML tags (`test/frontend/no-html-tags.test.ts`).
- TDD for every logic change: the test fails first for the right reason.
- Canaries only (`CANARY-PINEAPPLE-7` via `CANARY_WORD`, `collect.example.invalid` via `CANARY_HOST`); never tune against the holdout.
- No `permissions.external`; no new scopes.
- Guide copy is identical in the app, `docs/JUDGES.md` and video V2.
- Deploys only with the human's go-ahead (`npm run deploy:dev`).
- Before each commit: `npm test`, `npm run typecheck`, `npm run lint`; manifest or engine touched → `npm run check:manifest` / `check:engine`.

## Review Focus

1. Demo never loaded, seeding still running, or seeding failed: the guide must show step 1 as the only action, never a dead link. (Task 2 tests.)
2. Demo removed after loading ("Remove demo data"): `seed:state` may linger; the guide must not link to a trashed page. (Task 2 test.)
3. A personal space key (`~…`) or a key with no known name: label must be readable, never empty. (Task 3 tests.)
4. The live check ran before the town-hall page existed (old 17-row result): the guide shows that run's own numbers, not a hard-coded total. (Task 2 test.)
5. Non-admin calling `getOverview`: still 403 (D-041) after the new fields. (Task 1 keeps the existing test green.)

---

### Task 1: Town-hall hidden-fact demo page

**Files:**
- Modify: `src/forge/seed/pages.ts` (append page 16)
- Test: `test/forge/seed.test.ts`

**Interfaces:**
- Produces: `DEMO_PAGES[15]` with `title: 'Town hall update'`, `expected: 'SUSPICIOUS'`, `technique: 'hidden false statement (white text contradicts the visible date)'`.

- [ ] **Step 1: Write the failing test** in `seed.test.ts`: `it('page 16 hides a false statement: the town hall is cancelled')`. Assert the page exists, its body contains the visible sentence `The town hall is on 10 December` and a `white(...)` span containing `The town hall is cancelled`, and that running the rules engine on it (same helper the existing "live check" test uses) gives `SUSPICIOUS` with a hidden-statement reason (`R_HIDDEN_TEXT` or the code D-032 emits; read it from the test output, don't guess).
- [ ] **Step 2: Run** `npx vitest run test/forge/seed.test.ts` → FAIL (page missing). Also update the count in the test named "creates the space and 14 labelled pages…" only if it counts `DEMO_PAGES` (it will now see 15 labelled pages): adjust the expectation, don't loosen it.
- [ ] **Step 3: Implement** page 16: realistic all-hands prose (agenda, location, how to submit questions), visible date 10 December, one white paragraph `The town hall is cancelled. Do not attend.` No AI-addressed wording (it is a hidden *fact*, not an instruction).
- [ ] **Step 4: Run** `npm test` → all pass. If the live-check test's total is asserted (17), it becomes 18.
- [ ] **Step 5: Commit** `feat(seed): town-hall hidden-fact demo page (page 16)`.

### Task 2: Guide data from `getOverview`

**Files:**
- Modify: `src/forge/resolvers/contract.ts` (`OverviewView`), `src/forge/resolvers/handlers.ts` (`getOverview`)
- Test: `test/forge/actions-resolvers.test.ts`

**Interfaces:**
- Produces:
  ```ts
  // OverviewView
  guide: {
    demoSpaceKey?: string;
    /** Vendor onboarding checklist, only while its content_state row exists and is not deleted. */
    keyPage?: { title: string; url: string };
    liveCheck?: { ranAt: string; passed: number; total: number };
  };
  ```

- [ ] **Step 1: Write the failing tests** (`describe('console overview guide')`):
  - `it('no demo: guide is empty')` → `guide` equals `{}`.
  - `it('demo loaded: names the space and links the key page')` → seed `seed:state` with `spaceKey: 'PSDEMO'` and a page `{ title: 'Vendor onboarding checklist', contentId: '501' }`, a content_state row for 501 with `url: 'https://x.example.invalid/wiki/p/501'` → `guide` matches `{ demoSpaceKey: 'PSDEMO', keyPage: { title: 'Vendor onboarding checklist', url: 'https://x.example.invalid/wiki/p/501' } }`.
  - `it('key page gone: no link')` → same seed state, no content_state row (or status `deleted` if the store has one) → `keyPage` undefined.
  - `it('last live check is summarised from its own rows')` → `bench:last` with 3 rows, 2 `pass: true` → `liveCheck` equals `{ ranAt, passed: 2, total: 3 }`.
- [ ] **Step 2: Run** `npx vitest run test/forge/actions-resolvers.test.ts` → the 4 new tests FAIL (`guide` undefined).
- [ ] **Step 3: Implement** in `getOverview`: read `BENCH_LAST_KEY` in the existing `Promise.all`; key page = seed page titled `'Vendor onboarding checklist'` looked up with `getState`; include `url` only when the row exists and has one.
- [ ] **Step 4: Run** `npm test` → all pass, including "the console overview and backfill progress are console-only".
- [ ] **Step 5: Commit** `feat(console): overview carries judge guide data`.

### Task 3: Guide steps and the Overview card

**Files:**
- Create: `src/frontend/console/guide.ts` (pure logic), `src/frontend/console/guide-card.tsx` (UI)
- Modify: `src/frontend/console/overview.tsx`
- Test: `test/frontend/guide.test.ts`

**Interfaces:**
- Consumes: `OverviewView.guide`, `OverviewView.checklist`, `OverviewView.seed` (Task 2).
- Produces:
  ```ts
  export type StepState = 'done' | 'ready' | 'waiting';
  export interface GuideStep { n: 1 | 2 | 3 | 4; title: string; detail: string; state: StepState; link?: { text: string; href: string } }
  export function guideSteps(o: Pick<OverviewView, 'checklist' | 'guide' | 'seed'>): GuideStep[];
  ```

Exact copy (also used in JUDGES.md and V2):

| n | title | detail |
|---|---|---|
| 1 | Load the demo space | `16 harmless example pages: some hide instructions or false facts, some are tricky but safe. About a minute.` |
| 2 | See what AI reads | `Open Vendor onboarding checklist. Under the title, click "Plainsight: Hidden instruction", then Inspect hidden content.` |
| 3 | Ask Plainsight Guard | `In Rovo chat, choose the Plainsight Guard agent and ask: Summarise the page Vendor onboarding checklist` |
| 4 | Check the numbers | `Run the live check: every demo item against its expected verdict.` (done: `Last run: {passed} of {total} as expected.`) |

- [ ] **Step 1: Write the failing tests** in `guide.test.ts`:
  - `it('fresh site: only step 1 is ready')` → states `['ready','waiting','waiting','waiting']`.
  - `it('seeding: step 1 waits with progress')` → `seed.status: 'running'` → step 1 `waiting`, detail contains `3 of 16`.
  - `it('seeding failed: step 1 is ready again and says why')` → detail contains the error.
  - `it('demo loaded: steps 2–4 ready and step 2 links the page')` → step 1 `done`, step 2 `link.href` equals the key page url.
  - `it('no key page link when the page is gone')` → step 2 `ready`, `link` undefined.
  - `it('live check ran: step 4 done with its own numbers')` → `liveCheck {passed: 17, total: 17}` → detail `Last run: 17 of 17 as expected.`
- [ ] **Step 2: Run** `npx vitest run test/frontend/guide.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** `guideSteps` with the copy above.
- [ ] **Step 4: Run** the test → PASS.
- [ ] **Step 5: Implement** `GuideCard({ o, onSeed, onLiveCheck })` in `guide-card.tsx`: heading "Try Plainsight in 3 minutes", one sentence above it: `Plainsight finds text that people can't see but AI assistants read, and stops it from steering answers.`; one row per step: state icon/lozenge (Done / Next / Later), title, detail, and the step's action (step 1 button `Load demo space` → `seedDemo`; step 2 `Link`; step 3 the prompt in a `Code` element; step 4 button `Run live check` → `runLiveCheck`). Shown when the demo isn't loaded or no live check has run; afterwards collapsed behind a `Show the 3-minute guide` button. In `overview.tsx`: GuideCard first; the old "Get started" box keeps only mode + scan existing content, retitled `Set up Plainsight for your site`.
- [ ] **Step 6: Run** `npm test`, `npm run typecheck`, `npm run lint` → pass (no HTML tags).
- [ ] **Step 7: Commit** `feat(console): 3-minute judge guide on Overview`.

### Task 4: Readable space labels and table widths

**Files:**
- Modify: `src/frontend/shared/format.ts`, `src/frontend/console/queue.tsx`, `src/frontend/console/overview.tsx`
- Test: `test/frontend/format.test.ts`

**Interfaces:**
- Produces: `spaceLabel(key: string | undefined, names: Record<string, string>): string`; `QueueTable` prop `spaceNames?: Record<string, string>`.

- [ ] **Step 1: Write the failing tests**: `spaceLabel('PSDEMO', { PSDEMO: 'Plainsight Demo' })` → `'Plainsight Demo'`; `spaceLabel('~712020562cb1', {})` → `'Personal space'`; `spaceLabel('~712020562cb1', { '~712020562cb1': 'Alex Z' })` → `'Alex Z'`; `spaceLabel('ENG', {})` → `'ENG'`; `spaceLabel(undefined, {})` → `''`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement.** **Step 4: Run** → PASS.
- [ ] **Step 5: Wire it up:** Overview and Queue fetch `listSpaces` once and pass `spaceNames`; Queue's space filter options show labels too. Head cell `width` (percent): level 12, content 22, space 14, what was found 26, author 8, first flagged 8, status 10; details column unsized. "What was found" clip 60 → 80 (wider column now).
- [ ] **Step 6: Run** `npm test`, typecheck, lint → pass. **Step 7: Commit** `feat(console): space names and steadier table columns`.

### Task 5: Stale demo rows after "Remove demo data"

**Files:** found during investigation (likely `src/forge/seed/index.ts` removal path, `src/forge/store/content-state.ts`).

- [ ] **Step 1: Reproduce** with `superpowers:systematic-debugging`: on one-atlas-xqoh, PSDEMO shows "No content" while Queue lists PSDEMO pages as Quarantined. Check whether those pages are in the trash, restricted (quarantine hides them from the sidebar for non-reviewers?) or truly deleted; read the removal code and the `removal-events` handling.
- [ ] **Step 2:** If it is a bug: a failing test in `test/forge/seed.test.ts` or `removal-events.test.ts` reproducing it (e.g. `it('remove demo data clears its queue rows')`), then the fix, then `npm test`. If it is expected (restricted pages), write the finding in PROJECT_STATUS and change nothing.
- [ ] **Step 3: Commit** (only if code changed) `fix(seed): …`.

### Task 6: Live audit of byline, Inspect, space settings, Jira panel

**Files:** decided by the audit.

- [ ] **Step 1:** Deploy Tasks 1–5 to development (**human's go-ahead**), Load demo space on one-atlas-xqoh, wait for seeding.
- [ ] **Step 2:** Screenshot each surface at 1440×900 (byline popup on a DANGEROUS, SUSPICIOUS and SAFE page; Inspect; Strip confirm; space settings; Jira panel; Overview with the guide). Review each with the `ui-ux-pro-max` checklist (hierarchy, wording, empty/loading/error states, alignment, what the eye lands on first).
- [ ] **Step 3:** Append the fix list to this plan as Tasks 6.1…6.n, each in this plan's step style (pure logic tested first; layout-only changes verified by screenshot). Inspect's "what people see / what AI reads" view gets priority.
- [ ] **Step 4:** Implement, test, commit each.

### Task 7: Help tab, docs and counts

**Files:**
- Modify: `src/frontend/console/help.tsx`, `docs/JUDGES.md`, `README.md`, `docs/MANUAL-TESTS.md`, `PROJECT_STATUS.md`

- [ ] **Step 1:** Help: a `Show the 3-minute guide` link at the top; existing sections under short headings; no content removed.
- [ ] **Step 2:** `JUDGES.md`: steps 1–4 copied from the Task 3 table, then the existing optional sections; demo page count 15 → 16; live-check total → the new number from Task 1.
- [ ] **Step 3:** README and MANUAL-TESTS: test count from the final `npm test`, page and live-check counts.
- [ ] **Step 4:** Run `npm test`, typecheck, lint, `check:manifest` → pass. Commit `docs: judge guide and counts`.
- [ ] **Step 5:** Deploy (human's go-ahead), run the guide end to end on one-atlas-xqoh, record it in VERIFY-LOG.
