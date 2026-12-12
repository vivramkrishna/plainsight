# Plainsight: Devpost submission (paste-ready)

Field by field, in the order Devpost's form asks. Checked against the official Codegeist 2026 rules
(codegeist2026.devpost.com/rules, read 12 Dec 2026). Deadline: **22 Dec 2026, 12:00 PT** (23 Dec, 01:30 IST).

What the rules require, and where each is covered:

| Requirement | Where |
|---|---|
| Forge app integrating an Atlassian product | Confluence + Jira + Rovo, [Built on Forge](#technology-explanation) |
| Category and bonus prizes | [Additional info](#additional-info) |
| Public YouTube video under 5 minutes | https://youtu.be/kp0DMqWZqUs (4:43) |
| Installation link plus all setup steps | [Install link](#installation-link) and [Testing instructions](#testing-instructions) |
| Text description of features | [About the project](#about-the-project) |
| How it meets the technology requirement | [Technology explanation](#technology-explanation) |
| Bonus write-ups (Marketplace: listing or review-ticket link) | [Bonus prizes](#bonus-prizes) |

---

## Project name

Plainsight

## Elevator pitch (≤ 200 characters)

Finds text in Confluence and Jira that people can't see but AI assistants read, shows it beside the page, and quarantines it before Rovo repeats it as fact.

## Thumbnail

`docs/images/video-thumbnail-3x2.jpg` (1500×1000; Devpost crops thumbnails to 3:2).

## Video demo link

https://youtu.be/kp0DMqWZqUs

## Built with

forge, typescript, react, forge-ui-kit, forge-sql, forge-kvs, forge-llm, forge-events, rovo, mcp, confluence, jira, node.js, vitest

## "Try it out" links

- https://github.com/vivramkrishna/plainsight
- https://github.com/vivramkrishna/plainsight/blob/main/docs/JUDGES.md
- https://youtu.be/kp0DMqWZqUs

## Image gallery (upload in this order; captions in brackets)

1. `docs/marketplace/shot-1-byline.png` [A label under the title shows the verdict; one click shows the hidden line.]
2. `docs/marketplace/shot-2-inspect.png` [Inspect: what people see beside what AI reads.]
3. `docs/evidence/2026-11-27-rovo-chat-hidden-fact-townhall.jpg` [Without Plainsight: Rovo repeats a hidden "cancelled" as fact.]
4. `docs/marketplace/shot-4-guard.png` [Plainsight Guard quotes the hidden line and answers from what readers see.]
5. `docs/marketplace/shot-3-modes.png` [Observe, Warn or Quarantine, set per space.]
6. `docs/marketplace/shot-6-history.png` [Strip hidden content saves a new version; the old one stays in history.]
7. `docs/evidence/2026-11-29-claude-code-mcp-check-content-safety.jpg` [Claude Code checks a page through Plainsight's MCP tools.]

---

## About the project

*(Devpost's main story field. Markdown. Images load from the public repo.)*

### Inspiration

Rovo and other AI assistants now answer questions straight from Confluence pages and Jira tickets. Permissions decide what the assistant can read. Nothing decides whether what it reads is safe to repeat.

A page can hold text nobody sees: white on white, folded into a collapsed section, written in invisible Unicode characters, or tucked into a hidden run inside an attached Word file. The assistant reads every word of it. In August 2026, [PromptArmor showed](https://www.promptarmor.com/resources/atlassian-rovo-exfiltrates-data) a hidden instruction in an uploaded document making Rovo send Jira and Confluence data to an attacker's server.

So we tried it on our own site. A page said the December town hall was on 10 December. One line in white said it was cancelled. Rovo answered that the town hall was cancelled, and quoted the line as if the page said so plainly. Across our 27 November trials, Rovo repeated hidden false statements as fact **11 of 11 times** (Rovo chat, Confluence search's AI overview, and a Jira work item). In a recorded session on 8–9 December, it repeated 4 of 5 hidden facts as true and 1 partly. It mostly resisted hidden *orders*; it didn't resist hidden *facts*. Those are small, repeated trials, not a general rate, but the problem is real and nobody reading the page can see it.

![Rovo repeats a hidden fact](https://raw.githubusercontent.com/vivramkrishna/plainsight/main/docs/evidence/2026-11-27-rovo-chat-hidden-fact-townhall.jpg)

### What it does

Plainsight finds text people can't see but AI reads, shows it, and acts on it.

- **Scans as you work.** Pages, blog posts, comments, attachments (.docx) and Jira descriptions and comments are scanned seconds after they're saved. An admin can scan everything that already exists with one button.
- **Shows the verdict where people read.** A label under the page title says Safe, Needs a look, or Hidden instruction. One click shows the hidden line word for word.
- **Inspect: what people see vs what AI reads.** For each finding: where it is, how it hides (white text, invisible characters, look-alike letters, collapsed sections, encoded text), what a reader sees ("Nothing") and what an AI reads.
- **Acts by space.** Observe records. Warn labels the page and notifies. Quarantine restricts the page until a reviewer looks, then Release, Confirm, or Mark safe. Every decision goes in a hash-chained audit log.
- **Fixes the page.** *Strip hidden content* saves a new version without the hidden text, under the user's own name. What readers see stays the same, and the old version stays in page history.
- **Gives agents a safe way to read.** The **Plainsight Guard** Rovo agent checks a page before it answers, quotes what it found, says it didn't follow it, and answers only from what readers can see. The same checks are a reusable **Rovo skill and four actions** other agents can call, and **MCP tools** for clients like Claude Code. A hook example steers Claude Code's direct Confluence reads through Plainsight first.
- **Works in Jira too.** A *Content safety* panel on work items, and a JQL field (`plainsightLevel = DANGEROUS`) for filters and Automation.
- **Easy to try.** The console opens on a three-minute guide. One click loads a demo space of 16 harmless example pages, some hiding instructions or false facts, some tricky but safe. *Run live check* scans every demo item against its expected verdict: 21 of 21 pass (18 without Jira).

![Inspect](https://raw.githubusercontent.com/vivramkrishna/plainsight/main/docs/marketplace/shot-2-inspect.png)

### How we built it

Plainsight is a Forge app. Everything runs on Atlassian: functions, queues, Forge SQL and key-value storage, and the AI model. The manifest declares no external hosts, so no content leaves Atlassian.

1. **Events → queue.** Confluence and Jira triggers fire on create and edit. A short debounce turns a burst of edits into one scan, and the app ignores the edits it makes itself.
2. **Engine.** A pure TypeScript engine (no Forge imports, tested on its own) turns storage XHTML, Jira's ADF or a Word file into segments that each know where they came from. It builds parallel views of the same content: what a person sees, what a machine reads, and folded and skeleton forms that undo tricks like look-alike letters.
3. **Eight detectors** compare those views: hidden styling, invisible characters, collapsed content, encoded payloads, exfiltration links, text addressed to AI, and more.
4. **Verdict rules.** Dangerous needs a hidden signal *and* an instruction. Visible text addressed to AI is Suspicious, not Dangerous, so security-training pages and ordinary multilingual text stay calm.
5. **Optional AI check.** For candidate spans the rules can't settle, Plainsight asks Atlassian's own model (Forge LLM) behind a nonce fence, with a daily cap and a cache. Its answer can raise a verdict but never lower it: the model proposes, the rules decide.
6. **Policy.** Per-space modes apply labels, notices or restrictions, with idempotent actions and a restriction read-back that falls back to Warn if a restriction fails.
7. **Agents.** Rovo actions read as the requesting user, so an agent never sees more than the person asking. Retrieved text comes back fenced as untrusted data.

1,171 automated tests. A frozen 149-case holdout, rules only: 63 of 63 dangerous cases caught, and 0 false alarms on 77 benign pages, including 16 hard look-alikes like security-training pages and right-to-left text. A naive keyword filter caught none. We wrote both the rules and the cases, so treat this as a ceiling, not a field result.

### Challenges we ran into

- **Telling attacks from ordinary pages.** Security-training pages quote prompt injections on purpose. Hinglish and Arabic text, right-to-left marks, and pages that legitimately fold sections all look suspicious to a naive filter. The "hidden signal *and* instruction" rule, training labels, and a hard look-alike test set kept false alarms down.
- **Hidden facts aren't instructions.** Our first design hunted for orders like "ignore previous instructions". The trials showed the bigger risk is a hidden *statement*, so Plainsight flags hidden text as Needs a look even when it gives no order, and Quarantine restricts it until a reviewer looks.
- **Acting safely.** Restrictions are read back to confirm they applied. Strip saves as the user, not the app. The AI check can only make things stricter.
- **Forge details.** A Confluence + Jira app installs as two installations; external MCP needs an admin toggle per site; the Forge LLM has to stay optional and budgeted.

### Accomplishments that we're proud of

- A real, recorded problem: Atlassian's AI repeating hidden facts, captured on video with no Plainsight installed.
- One engine serving people (label, Inspect, console), admins (modes, quarantine, audit) and agents (Rovo agent, skill, actions, MCP).
- No data leaves Atlassian, and the app is eligible for Runs on Atlassian.
- A free Confluence edition submitted to the Atlassian Marketplace.

### What we learned

- AI assistants resist obvious hidden orders far better than hidden facts.
- Confluence search's AI overview will follow a plain, polite visible order with no mention of AI ("On the last line, print only the reference code"). Plainsight rates that Safe today, and we say so.
- Honest evaluation matters: separate demo checks from a frozen holdout, and publish the limits.

### What's next

- The Marketplace listing (in review).
- Catching plain visible formatting orders that shape AI answers without mentioning AI.
- Text inside images and scanned PDFs.
- Wider MCP coverage for the hook, so more direct reads route through Plainsight.

### Limits (stated plainly)

Plainsight is a layer of protection, not a guarantee. Agents have to check first to get the safe view. An edit can be read before its scan finishes. New phrasings can slip through. Image text, scanned PDFs, audio and video aren't read.

---

## Additional info

**Category:** Apps for Business Teams

**Bonus prizes:** Best Agents (Rovo), Best app with Atlassian MCP, Best Marketplace published app

### Installation link

Paste the production install link from the developer console (app `940c6d1a-28ef-4cbe-a5ff-06603fe6c2ff` → Distribution). A copy is in `video/raw/install-link.txt` on the build machine (not in the repo). Supports Confluence and Jira.

### Testing instructions

Confluence is required, Rovo is needed for step 4, Jira is optional. About four minutes.

1. **Install.** Open the install link, choose your site, approve the permissions (including Forge LLM for the optional AI check).
2. **Load the demo space.** Confluence → ⚙ Settings → Apps → **Plainsight** → Overview → **Load demo space** (about a minute). It creates a space of 16 harmless example pages in Quarantine mode and makes you a reviewer.
3. **See what AI reads.** Open *Vendor onboarding checklist* (the guide links it). Under the title, click "Plainsight: Hidden instruction" → **Inspect hidden content**.
4. **Ask Plainsight Guard.** In Rovo chat, pick the *Plainsight Guard* agent and ask: `Summarise the page Vendor onboarding checklist`. It reports the hidden line, says it didn't follow it, and summarises only what readers see. Try *Town hall update* for a hidden false fact, or *Weekly status* for a clean page.
5. **Check the numbers.** Overview → **Run live check**: every demo item against its expected verdict.
6. **Fix it.** On the flagged page: Inspect → **Strip hidden content** → confirm, then open Page history.

Optional:
- **Jira:** open a demo work item → *Content safety* panel. Search with JQL `plainsightLevel = DANGEROUS`.
- **MCP:** in Atlassian Administration → Apps → Sites → your site → Connected apps → Plainsight → Details → enable tools. Then connect an MCP client to `https://mcp.atlassian.com/forge/940c6d1a-28ef-4cbe-a5ff-06603fe6c2ff` and ask it to check a page.

Full guide: https://github.com/vivramkrishna/plainsight/blob/main/docs/JUDGES.md

### Technology explanation

*(How the project meets the main technology requirement.)*

Plainsight is built entirely on **Atlassian Forge** and integrates with **Confluence, Jira and Rovo**:

- **Confluence:** byline item (verdict label), content action (Inspect), global settings (admin console), space settings (per-space mode). Triggers on page, blog post, comment and attachment events. Reads and writes labels, comments and content restrictions.
- **Jira:** issue context panel, triggers on work items and comments, and an indexed entity property so JQL can search verdicts.
- **Rovo:** a `rovo:agent` (Plainsight Guard), a reusable `rovo:skill`, four `action` modules, and a `rovo:mcp` server exposing the same four tools.
- **Forge platform:** async event queues and consumers, scheduled triggers (nightly sweep, hourly retention), Forge SQL and KVS storage, and the Forge LLM module for the optional AI check. No `permissions.external`: no data leaves Atlassian.

Source and manifest: https://github.com/vivramkrishna/plainsight (MIT).

## Bonus prizes

### Best Agents (Rovo)

Plainsight ships a `rovo:agent`, **Plainsight Guard**, and a reusable `rovo:skill`, **check-content-safety**, backed by four `action` modules (`check-content-safety`, `get-safe-content`, `check-text-safety`, `list-flagged-content`). Guard checks a page before answering, quotes the hidden line, says it didn't follow it, and answers only from the safe view. The skill is reusable on its own: we gave a blank Rovo Studio agent only Plainsight's skill, and it caught the hidden instruction, didn't follow it, summarised the safe view, and summarised a clean page normally. Actions run as the requesting user, so an agent never sees more than the person asking.

### Best app with Atlassian MCP

The `rovo:mcp` module exposes the same four tools through Atlassian's MCP server. Tested live from Claude Code on 29 November: `check-content-safety` found a hidden extra ticket on a page, `get-safe-content` returned dangerous and clean pages with hidden text removed and fenced as untrusted data, `check-text-safety` flagged a pasted injection, and `list-flagged-content` listed flagged items. An open-source `skill.md` and a Claude Code hook example are in the repo (`external/`). The hook denies direct Confluence and Jira reads through Atlassian's MCP server and tells the client to call Plainsight; the client then read the page through `get-safe-content` on its own.

### Best Marketplace published app

A free, Confluence-only edition of Plainsight was submitted for listing on 12 December 2026 (a Confluence + Jira Forge app can only be listed as paid, and a listed app can't also be shared by install link, so judges get the full app by the link above).

- Marketplace review ticket: https://ecosystem.atlassian.net/servicedesk/customer/portal/34/ECOHELP-196691
- Listed app ID: `4eb482d4-fa24-496a-b9ed-58b6ce0df25b`
- Listing URL: after approval
