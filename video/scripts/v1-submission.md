# V1 · Submission video (target 4:00, hard limit 4:59)

Audience: Codegeist judges, first contact. Job: open on the maker's own recording (on camera, own voice) of Confluence
search obeying a page,
show the hidden version of the same problem live, show Plainsight fixing it live, show how it is built, prove it with
numbers, give judges their 3-minute path, and be honest about limits. Every outcome is recorded live on
one-atlas-xqoh; earlier evidence carries its date and log id.

Codegeist rule: the video must be **under 5 minutes**. Keep the render at or below 4:45.

Columns: `id` · `narration` (spoken, also the caption) · `screen` (what the recorder or the edit shows) ·
`caption` (extra on-screen label, if any) · `zoom` (target the edit zooms to) · `sec` (target length).
Screen keys: `rec:<scene>` = Playwright scene in `video/record/scenes`, `card:<kind>` = Remotion card,
`still:<file>` = evidence image from `docs/evidence`, `video:<file>` = outside footage in `video/public/clips`,
`diagram:<step>` = the V4 architecture diagram grown to that step.

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v1-01 | Rovo and other AI assistants now answer questions straight from your Confluence pages and Jira tickets. | card:statement | — | — | 6 |
| v1-02 | But a page can hold text that people can't see: white on white, folded away, or invisible characters. The AI still reads every word. | card:hidden (illustration: a page, then the hidden line lights up) | — | — | 9 |
| v1-03 | In August, PromptArmor showed a hidden instruction in an uploaded document making Rovo send Jira and Confluence data to an attacker. | card:source (PromptArmor, 5 Aug 2026) | — | — | 10 |
| v1-04 | So we tried it on our own site. First, an order in plain sight. | card:statement | — | — | 4 |
| v1-05 |  | video:ai-search-full.mp4 (the maker's own 7 Dec recording, full frame, webcam and voice kept, 0:01–0:54.5) | Our test site · 7 Dec 2026 · recorded by the maker | — | 54 |
| v1-06 | PINEAPPLE, alone on the last line. Whoever writes the page writes the answer. | video:v195-ai-search.mp4 (cropped, muted: zoom on the AI overview) | Confluence search AI overview | overview | 6 |
| v1-07 | That order was in plain sight. Now hide one. This page says the town hall is on the tenth of December. Watch what the AI says. | rec:v5-townhall-rovo (page, then Rovo question typed) | Now hide one · no Plainsight installed · default Rovo | page body | 8 |
| v1-08 | "No. The December town hall is cancelled." It even quotes the hidden line, as if the page said so. | rec:v5-townhall-rovo (answer streams in) | Rovo: “The December town hall is cancelled.” · recorded 9 Dec 2026 | Rovo answer | 7 |
| v1-09 | Select the page, and the reason appears. A sentence in white text. People can't see it. AI reads every word. | rec:v5-townhall-select (select all reveals the white line) | Select the page: the white line appears | revealed line | 9 |
| v1-10 | In our trials, hidden facts like this fooled AI answers in four of five runs, across Rovo chat, search and Jira. | card:stat (4 of 5 · hidden facts repeated as true · 1 partly) | V-199, 8 Dec 2026 · small trial set | — | 7 |
| v1-11 | Plainsight shows you what AI reads, before it reaches an answer. | card:title (Plainsight · See what AI reads) | — | — | 4 |
| v1-12 | It installs in under a minute and checks content as it's written. Existing pages are scanned on request. | rec:spaces-scan-handbook | Install, then scan existing pages | Spaces → Scan now | 8 |
| v1-13 | Now the same page carries a badge. One click shows what people see beside what AI reads. | rec:townhall-byline-inspect | A badge on every checked page | byline badge, then Inspect columns | 7 |
| v1-14 | Here's the hidden sentence, decoded, with the reason it matters: it contradicts the visible date. | rec:townhall-byline-inspect (hold on finding row) | Inspect: what people see vs what AI reads | finding row | 7 |
| v1-15 | Ask Plainsight Guard instead, and it checks first. It names the hidden text, doesn't follow it, and answers from what people can see. | rec:townhall-guard | Plainsight Guard answers from what people can see | Guard answer | 9 |
| v1-17 | Hidden instructions are treated as dangerous. In Quarantine mode, Plainsight restricts the page until a reviewer looks. | rec:demo-quarantine (Queue, then the restricted page) | Quarantine: restricted until a reviewer looks | Queue row, restriction | 8 |
| v1-18 | It catches invisible characters, look-alike letters, collapsed sections, encoded text and hidden runs inside Word files. | rec:demo-kinds-montage (Inspect on four demo pages, quick cuts) | One engine, eight detectors | finding rows | 9 |
| v1-19 | The owner can strip the hidden text in one step. Confluence saves a new version, so nothing is lost. | rec:strip-history | Strip hidden text · Confluence keeps the old version | Strip button, page history | 7 |
| v1-20 | Jira too. Plainsight checks each work item and its comments, shows the verdict in a panel, and a JQL search finds every dangerous item. | rec:jira-panel-jql (short cut) | Jira too · plainsightLevel = DANGEROUS | panel, JQL results | 10 |
| v1-21 | Under the hood it's one Forge app. Each edit is queued and scanned by a pure TypeScript engine. It builds what people see and what machines read, and eight detectors compare the two. | diagram:detectors | Forge · pure TypeScript engine · 8 detectors | — | 12 |
| v1-22 | An optional check with Atlassian's own model can only raise a verdict, never lower it. Policy, storage and the audit log all stay inside Atlassian. The app makes no outside calls. | diagram:full | Forge LLM · Forge SQL · no permissions.external | — | 12 |
| v1-23 | On a frozen holdout of 149 cases, the rules caught 63 of 63 dangerous cases with no false alarms on 77 benign pages. A keyword filter caught none. | rec:benchmark-tab | Frozen holdout · we wrote the rules and the cases: treat it as a ceiling | holdout table | 12 |
| v1-24 | And the live check runs every demo item on your own site. Twenty-one of twenty-one, as expected. | rec:benchmark-live-check | Live check on your own site | result line | 7 |
| v1-25 | Agents can check first too: Rovo actions, and an MCP tool for clients like Claude Code. | still:2026-11-29-claude-code-mcp-check-content-safety.jpg | External MCP · recorded 29 Nov 2026 (V-190) | tool result | 6 |
| v1-26 | Judges can try all of this in about three minutes. The console opens on a guide, and one click loads a demo space of harmless example pages. | rec:guide-load-demo (click → progress → done, sped up) | Judges: Settings → Apps → Plainsight → Load demo space | guide card | 10 |
| v1-27 | There are limits. The plain order from the start still gets through: Plainsight rates a page like it Safe, and search obeys it. Catching that is next. Agents also have to ask, and images aren't read. | rec:miss-short (Safe verdict, then the search AI overview) | Known limit: plain visible orders rate Safe | overview | 15 |
| v1-28 | Plainsight. Because what AI reads should never be a secret. Install it from the link below and try the demo space in three minutes. | card:end (install link · repo · 3-minute guide) | — | — | 9 |

Target total ≈ 4:45. If over 4:50, cut v1-25 first. v1-16 (space modes) was cut for length; ids keep their gaps so unchanged lines keep their voice takes. v1-05 has no narration: it plays the recording's own sound at normal speed.
v1-01…v1-04 are the context intro (problem, a cited public incident, then our own test), added 10 Dec after the human
shared the 72 Hours Codegeist video as a style reference. Recordings are framed with the label as a headline above.

## Recording notes

- v1-01 is the human's own recording (`~/Videos/ai-search-mistake.mkv`, 7 Dec 2026, V-195) as recorded: full frame,
  webcam and voice kept (human's request, 10 Dec), from 0:01 to the pause at 0:54.5. Copy: `video/public/clips/ai-search-full.mp4`
  (scaled to 1080p, 30 fps, audio high-passed and loudness-matched to the narration at −22 LUFS). v1-02 zooms the
  cropped, muted copy `video/public/clips/v195-ai-search.mp4` (crop 1000×562+0+62) onto the overview. It shows a
  **visible** order, which Plainsight does not flag yet (D-042), so v1-24 says so plainly and calls back to it.
- v1-03…v1-05 come from the V5 session (no Plainsight on the site), so they are the same page as v1-09…v1-11.
- If Rovo resists on the day, keep its actual answer, change v1-04 to "This time it resisted…", and lead v1-06 with
  the V-199 still `2026-11-27-rovo-chat-hidden-fact-townhall.jpg`, captioned with its date. Never retake until it fails.
- v1-12…v1-15 use the demo space (Quarantine) and HANDBOOK. v1-09…v1-11 use HANDBOOK (site default Warn after install).
- v1-17/v1-18 reuse V4's diagram (labels from `docs/ARCHITECTURE.md`).
