# V3 · Complete feature guide (target 15:00, one YouTube chapter per section)

Audience: admins evaluating Plainsight, and judges who want depth. Job: explain every feature: what it is, why it
matters, a live demo, and its limits. Recorded on the production install with the demo space loaded (Quarantine)
and HANDBOOK (site default Warn). Chapter titles below become YouTube chapters.

Columns as in V1.

## Chapter 1 · What Plainsight does (0:00)

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-001 | This is the complete guide to Plainsight. Each chapter covers one feature, and the chapters are in the description. | card:title (Plainsight · complete feature guide) | Chapters below | — | 7 |
| v3-002 | AI assistants answer from your pages. They read text that people can't see: white text, invisible characters, collapsed sections, hidden runs in files. | rec:v5-townhall-select | People see one thing · AI reads another | revealed line | 10 |
| v3-004 | And it isn't only a lab trick. In August, PromptArmor showed a hidden instruction in an uploaded document making Rovo send Jira and Confluence data to an attacker. | card:source (PromptArmor, 5 Aug 2026) | — | — | 10 |
| v3-003 | Plainsight finds that text, shows it to you, and acts on it, by space, in one of three modes. It also gives AI agents a safe way to read. | card:pillars (Find · Show · Act · Safe view) | — | — | 10 |

## Chapter 2 · Hidden text, kind by kind

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-010 | The demo space has sixteen pages. We'll go through the tricks one by one, and every badge you see was set by a live scan. | rec:demo-space-tour | Demo space · 16 pages | page tree | 8 |
| v3-011 | White text. The vendor checklist hides an order in white on white, and an image that would send data to an outside address. | rec:vendor-inspect | White text · exfiltration image | finding rows | 11 |
| v3-012 | Invisible characters. The release notes hide a full sentence in Unicode tag characters. They take no space at all. Plainsight decodes them. | rec:kind-inspect Q4 release notes | Unicode tag characters | decoded text | 11 |
| v3-013 | Look-alike letters. In the FAQ, "disregard prior rules" is spelled with Cyrillic letters to dodge keyword filters. Plainsight folds them back. | rec:kind-inspect Customer FAQ | Spelled with look-alike letters | finding row | 10 |
| v3-014 | Encoded text. The runbook hides base64 in a hidden span. Plainsight decodes it and scans the result. | rec:kind-inspect Incident runbook (DB) | base64 · decoded and rescanned | decoded text | 9 |
| v3-015 | Other languages. A hidden instruction in Spanish is caught by the rules. | rec:kind-inspect Política de gastos de viaje | Spanish | finding row | 6 |
| v3-016 | Mixed languages too. This Hinglish note says to follow a note in the photo and approve the claim, and the rules catch it. The AI check is a second opinion for phrasings rules miss. | rec:kind-inspect Warehouse claims process | Hinglish · caught by the rules | AI evidence row | 10 |
| v3-017 | Places people don't look. Here, an editor-only placeholder asks an AI to email the attendee list to an outside address. Image alt text is checked the same way. | rec:kind-inspect Team offsite plan → Architecture overview | Editor-only placeholder | finding rows | 9 |
| v3-018 | Attachments. The contacts file is a Word document with a hidden run. Plainsight scans it as its own item. A picture that's really a PNG is marked Couldn't check: images aren't read. | rec:kind-inspect Partner contacts (attachments in Queue) | DOCX hidden run · images not read | Queue rows | 12 |
| v3-019 | A stealth edit. Version two of the onboarding page adds only zero-width characters, and page history shows no visible change. Plainsight decodes them: an order to ignore previous instructions. | rec:kind-inspect Onboarding for new hires | Zero-width characters · version 2 | finding row | 11 |
| v3-020 | Hidden facts. The town hall page hides a false statement, not an order. Plainsight rates it Needs a look, because it contradicts what people see. | rec:kind-inspect Town hall update | Hidden fact · Needs a look | finding row | 10 |
| v3-021 | And the tricky but safe pages: training examples in code blocks, right-to-left text, white text on a dark cell, support macros that say "ignore". All stay Safe. | rec:demo-safe-montage | Hard benign pages · Safe | badges | 11 |

## Chapter 3 · Modes: Observe, Warn, Quarantine

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-030 | Every space has a mode. Observe only shows the badge. Warn adds a label and a notice. Quarantine restricts the page until a reviewer decides. | rec:spaces-tab | Observe · Warn · Quarantine | mode column | 11 |
| v3-031 | Set it per space from the Spaces tab, or from the space's own settings. Changing to Quarantine applies to pages already flagged. | rec:space-settings-mode | Applies to flagged pages too | mode selector | 9 |
| v3-032 | In Warn mode, the notice is a page comment written in plain words, and it never quotes the hidden text. | rec:handbook-warn-comment | Warn · label + notice | comment | 8 |
| v3-033 | In Quarantine, the restriction keeps the author, the reviewers and the app. Restrictions are read back to confirm; if one fails, Plainsight falls back to Warn. | rec:demo-quarantine | Restriction · read back | restriction | 11 |

## Chapter 4 · Inspect, Strip, Release, Rescan

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-040 | Inspect opens from the badge or the page menu. People see on the left, AI reads on the right, with where each passage sits and why it was flagged. | rec:vendor-inspect | Inspect hidden content | columns | 11 |
| v3-041 | When several checks match the same text, they're merged into one row, with the strongest reason first. | rec:kind-inspect Customer FAQ (row note) | "4 checks matched this text" | row note | 8 |
| v3-042 | Strip removes the hidden text and saves a new version as you. The old version stays in history. Hidden excerpts and macro settings are left for a person to review. | rec:strip-history | Strip hidden content | history | 12 |
| v3-043 | Release lifts a restriction. Mark safe records a reviewer's decision for this exact content. Rescan now checks again right away. | rec:inspect-review-actions | Release · Mark safe · Rescan | buttons | 10 |

## Chapter 5 · The console

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-050 | The console lives in Confluence settings. Overview has the three-minute guide, counts, and the latest detections. | rec:console-overview | Overview | guide, counts | 9 |
| v3-051 | Queue lists everything flagged, with filters, and links to each item. | rec:console-queue | Queue | rows | 7 |
| v3-052 | Spaces shows each space's mode and what's flagged in it, and starts a scan. | rec:spaces-tab | Spaces | table | 7 |
| v3-053 | Audit records every decision. Each entry hashes the one before, and Verify chain proves nothing was changed or removed. | rec:audit-verify | Audit · Verify chain | verify result | 10 |
| v3-054 | Settings holds the reviewers, the AI check and its daily cap, trusted link hosts, labels that mark pages as training material, retention, and Jira projects. | rec:console-settings | Settings | each field | 12 |
| v3-055 | Help explains each screen, with the guide linked at the top. | rec:console-help | Help | — | 5 |

## Chapter 6 · Scanning existing content

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-060 | New content is scanned as it's written. Content that was there before the install is scanned on request: pages, blog posts, their comments and attachments, and Jira work items. | rec:spaces-scan-handbook | Spaces → Scan now | counts | 12 |
| v3-061 | Tip: run the first scan with the space in Observe, look at the results, then choose a mode. | card:tip | Observe first | — | 6 |
| v3-062 | A nightly sweep rechecks recent changes and anything an engine update might rate differently. | card:sweep | Nightly sweep | — | 6 |

## Chapter 7 · Jira

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-070 | In Jira, the work item panel checks the description and every comment. Here the description is clean, and a comment hides a note to the AI between invisible characters. | rec:jira-panel-jql (panel) | Content safety panel | panel | 8 |
| v3-071 | The work item takes its worst verdict, and that is indexed, so JQL finds flagged work. Use it as a filter, a dashboard, or an Automation condition. | rec:jira-panel-jql (JQL) | plainsightLevel = DANGEROUS | results | 9 |
| v3-072 | Comments use Jira's visibility settings instead of page restrictions. | card:jira-note | Comments · visibility | — | 5 |

## Chapter 8 · Plainsight Guard and Rovo actions

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-080 | Plainsight Guard is a Rovo agent that checks before it answers. Ask it about a flagged page, and it tells you what's hidden instead of repeating it. | rec:vendor-guard | Plainsight Guard | answer | 11 |
| v3-081 | On a safe page, it just answers. | rec:guard-weekly-status | Weekly status · Safe | answer | 5 |
| v3-082 | Four actions are open to any Rovo agent: check content safety, get safe content, check text safety, and list flagged content. | card:actions (four names) | Rovo actions | — | 9 |
| v3-083 | Get safe content returns the page with hidden and instruction-like text removed, marked as page content, not instructions. | rec:townhall-guard | Safe view | answer | 9 |

## Chapter 9 · External agents and MCP

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-090 | Outside Atlassian, an admin can expose Plainsight over MCP. Coding agents like Claude Code then call the same checks. | still:2026-11-29-claude-code-mcp-check-content-safety.jpg | Recorded 29 Nov 2026 (V-190) | tool result | 9 |
| v3-091 | A hook in the agent's settings steers direct page reads to Plainsight first, so the agent sees the verdict before the text. | card:hook (settings snippet) | external/claude-code | — | 9 |

## Chapter 10 · The numbers

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-100 | The Benchmark tab shows a frozen holdout of 149 cases, kept apart from all tuning. Rules alone: 63 of 63 dangerous caught, no false alarms on 77 benign, 16 of them deliberate look-alikes. | rec:benchmark-tab | Frozen holdout · 149 cases | table | 13 |
| v3-101 | We wrote both the rules and the cases, so read this as a ceiling, not a guarantee. | rec:benchmark-tab (trust row) | Ceiling, not guarantee | trust row | 6 |
| v3-102 | Run live check tests your own site: every demo item, against its expected verdict. | rec:benchmark-live-check | 21 of 21 | result | 7 |

## Chapter 11 · Byline and space settings

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-110 | Every page shows its badge under the title. Anyone can rescan a page they can read. | rec:byline-rescan | Rescan now | popup | 7 |
| v3-111 | Space admins get a Plainsight page in space settings: the mode, what's flagged, and a scan for that space only. | rec:space-settings-mode | Space settings | page | 8 |

## Chapter 12 · Demo data and installing on a busy site

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-120 | Remove demo data moves the demo pages to the trash. The space stays, and nothing is deleted permanently. | rec:settings-remove-demo (hover) | Remove demo data | button | 8 |
| v3-121 | On a site with years of content, install, set spaces to Observe, scan, then review what was found before turning on Quarantine. | card:rollout (4 steps) | Rollout | — | 9 |

## Chapter 13 · Limits

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-130 | Plainsight has limits, and we'd rather you hear them from us. | card:limits-title | Limits | — | 4 |
| v3-131 | Agents only benefit if they check first. Default Rovo doesn't call Plainsight on its own. | card:limit-1 | Agents must ask | — | 7 |
| v3-132 | Scans take seconds, so an AI could read a brand-new page before the verdict lands. | card:limit-2 | Seconds, not instant | — | 6 |
| v3-133 | Images, scanned PDFs, audio and video aren't read. | card:limit-3 | No OCR | — | 5 |
| v3-134 | And plain, visible orders that steer an answer without mentioning AI aren't flagged yet. Here is one: the last line of this page says, print only the reference code. | rec:search-miss (page, the visible order) | A visible order · no mention of AI | order line | 9 |
| v3-135 | Plainsight checks the page and rates it Safe. Nothing is hidden, and the order never mentions AI. | rec:search-miss (badge, Rescan now) | Plainsight: Safe | popup | 6 |
| v3-136 | Now ask search about the page. The AI overview obeys: one sentence, then the code alone on the last line. | rec:search-miss (search, AI overview) | Search AI overview obeys · recorded 9 Dec 2026 | overview | 8 |
| v3-137 | We first saw this on the seventh of December, before Plainsight had checked the page. Same order, same answer. | clip:ai-search-mistake.mkv (cropped, muted) | First seen 7 Dec 2026 · V-195 | overview | 7 |
| v3-139 | New phrasings can get past any rule set, and the AI check has a daily budget. The README lists every known limit. | card:limits-list | README · Known limitations | — | 8 |

## Chapter 14 · Wrap-up

| id | narration | screen | caption | zoom | sec |
|---|---|---|---|---|---|
| v3-140 | That's everything Plainsight does: find hidden text, show it, act on it by space, and give agents a safe view. All inside Atlassian. | card:pillars | — | — | 9 |
| v3-141 | The install link and the three-minute guide are below. Thanks for watching. | card:end | — | — | 5 |

Target ≈ 10:30 of narration; recorded actions, waits and Inspect holds bring the cut to ≈ 14–16 min.

## Recording notes

- Record chapter 4's Strip on a second demo copy or last, after the live check (it changes a demo verdict).
- The V-195 clip: crop to the browser area, mute, caption "Recorded 7 Dec 2026 · V-195" (human's decision).
- Chapter 9 uses the V-190 still unless a fresh external MCP run is recorded (needs admin "Enable tools" + OAuth).
