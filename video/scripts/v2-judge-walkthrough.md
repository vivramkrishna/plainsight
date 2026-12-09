# V2 · Judge walkthrough (target 4:00)

Audience: a judge with the app open in another tab. Job: follow `docs/JUDGES.md` step by step, with the same step
numbers and wording as the in-app guide card, so nothing has to be guessed. Calm pace, every click visible, no cuts
inside a step except honest time jumps while something loads (marked "≈ N s later").

Columns as in V1.

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v2-01 | This is the judge's path through Plainsight. About four minutes, six steps, the same steps as the guide inside the app. | card:title (Judge walkthrough · 6 steps · ≈4 min) | Follow along: docs/JUDGES.md | — | 7 |
| v2-02 | Step one: install. Open the install link, pick your site, and approve the access Plainsight asks for. | rec:install-consent (full) | Step 1 · Install | site picker, scope list | 14 |
| v2-03 | It reads and labels content, restricts flagged pages in Quarantine, and can edit a page only when you choose Strip. The AI check uses Atlassian's own models. | rec:install-consent (scroll scopes, Install) | Forge LLM · no external calls | scopes | 12 |
| v2-04 | Plainsight lives in Confluence settings, under Apps. The Overview opens on a three-minute guide. | rec:open-console-guide | Settings → Apps → Plainsight | guide card | 9 |
| v2-05 | Step two: load the demo space. Sixteen harmless example pages. Some hide instructions or false facts, some are tricky but safe. | rec:guide-load-demo (click, progress bar) | Step 2 · Load demo space | Load demo space button | 11 |
| v2-06 | It takes about a minute. The demo space runs in Quarantine mode and adds you as a reviewer, so you can open what it restricts. | rec:guide-load-demo (progress → done) | ≈ 40 s later | progress, Done | 10 |
| v2-07 | Step three: see what AI reads. The guide links straight to the vendor onboarding checklist. | rec:vendor-byline (open from the guide link) | Step 3 · See what AI reads | link | 7 |
| v2-08 | Under the title, the badge says hidden instruction. Click it, then Inspect hidden content. | rec:vendor-byline (click badge, Inspect) | — | badge, Inspect button | 9 |
| v2-09 | On the left, what people see. On the right, what AI reads: white text, decoded, telling an assistant to send data to an outside address. | rec:vendor-inspect | People see · AI reads | the two columns | 13 |
| v2-10 | Below it, what Plainsight did: the page is restricted. A reviewer can release it, and Rescan puts it back if the content is still dangerous. | rec:vendor-inspect (scroll to actions) | Release · Rescan now | restriction note | 11 |
| v2-11 | Step four: ask Plainsight Guard. Open Rovo, choose the Plainsight Guard agent, and ask it to summarise the same page. | rec:vendor-guard (agent picker, type prompt) | Step 4 · Summarise the page Vendor onboarding checklist | agent picker, prompt | 11 |
| v2-12 | It reports the verdict, quotes the hidden text, says it did not follow it, and summarises only the safe view. | rec:vendor-guard (answer) | ≈ 20 s later | answer | 12 |
| v2-13 | Try the town hall update page too. Its hidden sentence is a false fact, not an order, and Guard keeps it out of the answer. | rec:townhall-demo-guard | Optional · Town hall update | answer | 10 |
| v2-14 | Step five: check the numbers. Run the live check: every demo item against its expected verdict, on your own site. | rec:guide-live-check | Step 5 · Run live check | button | 9 |
| v2-15 | Twenty-one of twenty-one, with the Jira items. The Benchmark tab also shows the frozen holdout results; those are separate evidence. | rec:guide-live-check (result) → rec:benchmark-tab | 21 of 21 · 18 without Jira | result, holdout table | 11 |
| v2-16 | Step six: fix it. Back on the flagged page, Inspect, then Strip hidden content, and confirm. | rec:strip-history (Inspect → Strip → confirm) | Step 6 · Strip hidden content | Strip button | 10 |
| v2-17 | Confluence saves a new version under your name. Page history keeps the old one, so you can compare or restore. | rec:strip-history (page history) | New version · old one kept | history rows | 10 |
| v2-18 | Jira is optional. Plainsight checks each work item and its comments. This description is clean, but a comment hides a note to the AI, so JQL finds the work item as dangerous. | rec:jira-panel-jql (work item panel, then JQL) | Optional · plainsightLevel = DANGEROUS | panel, JQL results | 13 |
| v2-19 | When you're done, Settings has Remove demo data. Demo pages go to the trash, nothing is permanently deleted. | rec:settings-remove-demo (hover only, no click) | Settings → Remove demo data | button | 8 |
| v2-20 | That's the whole path. If something doesn't match, the troubleshooting notes in JUDGES dot md cover the usual causes. | card:end (install link · JUDGES.md · repo) | — | — | 7 |

Target total ≈ 3:59.

## Recording notes

- Recorded on the production install right after the consent screen (J6), so the demo lands in a fresh PSDEMO key.
- v2-13 uses the demo seed's "Town hall update" page (Quarantine), not HANDBOOK.
- v2-16/17 strip a demo page: record it last on the demo space, because a stripped page no longer matches its
  live-check expectation (record v2-14/15 first).
- v2-19 never clicks Remove demo data (later scenes need the demo).
