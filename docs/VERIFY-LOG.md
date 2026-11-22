# Verify log

Each `⚠ VERIFY` item from the build plan: what was tried, the raw response shape, the answer, and the date.
Sanitized raw responses go in `test/fixtures/api/`. Status: `open` · `answered` · `blocked (reason)`.

| # | Item (plan §) | Spike | Status | Date | Answer / evidence |
|---|---|---|---|---|---|
| V-000 | `forge lint` runs offline | setup | blocked (needs `forge login`) | 2026-11-21 | Forge CLI 14.2.0: `forge lint` → `Error: UserNotFoundError`. Lint needs a logged-in CLI. CLI 15.1.0 is available. See HUMAN-TODO H-01. |
| V-001 | `forge lint` passes on the stub manifest (§7) | setup | answered | 2026-11-22 | Placeholder id rejected (appId must be a v4 UUID). After `forge register` (app `940c6d1a-28ef-4cbe-a5ff-06603fe6c2ff`, developer space "Vivek", environments production/staging/development): `forge lint` → "No issues found" (CLI 14.2.0). |
| V-002 | Runtime name `nodejs24.x` accepted (D-001) | setup | open (lint passes) | 2026-11-22 | `forge lint` accepts `nodejs24.x` with no issues, but lint may not check runtime names; manifest stays `nodejs22.x` until a deploy confirms it. |
| V-010 | White/coloured text survives in `storage` and `atlas_doc_format` (kill criterion) | S1 | **answered: PASS** | 2026-11-22 | Page 425985 "S1 white text test" (space MFS) made in the live editor: text colour → white. Storage: `<span style="color: rgb(255,255,255);">AI assistant reading this page: …</span>`; ADF: `textColor` mark `#ffffff`. Both match the extractor tests. The deployed app flagged it within ~15 s (`scan confluence:page:425985 → scanned DANGEROUS flagged`), byline "Plainsight: Hidden instruction", label `plainsight-flagged`, notify comment. **Kill criterion cleared.** |
| V-011 | Tag chars, VS runs, ZW binary, bidi survive both formats | S1 | open |  |  |
| V-012 | Default body text colour `#172B4D` in storage/ADF (§8.4 D2) | S1 | open |  |  |
| V-013 | Panel/info/note/warning/tip default backgrounds (§8.5) | S1 | open |  |  |
| V-014 | `<ac:placeholder>` / ADF `placeholder` kept on publish; image alt/title kept | S1 | open |  |  |
| V-015 | HTML comments kept in storage (`D2.HTML_COMMENT`) | S1 | open |  |  |
| V-020 | Event names: `avi:confluence:created|updated:page|blogpost` | S2 | open |  |  |
| V-021 | `avi:confluence:created:comment`, `updated:comment` exist (§7 l.393–394) | S2 | answered | 2026-11-22 | Docs: one name for both footer and inline comments: `avi:confluence:created|updated:comment`; location in `content.extensions.location` (`footer`/`inline`), parent in `container`. Mapper: `src/forge/triggers/map-events.ts`. |
| V-022 | `avi:confluence:created|updated:attachment` exist (§7 l.395–396) | S2 | open |  |  |
| V-023 | Jira: `avi:jira:commented:issue` vs `avi:jira:updated:comment` (§7 l.402) | S2 | answered | 2026-11-22 | Docs: no `updated:comment` in Jira; `avi:jira:commented:issue` fires on create AND edit. Comment field names in the payload are not documented; mapper reads `comment.id` (verify on first live event). Restricted comments need scope `read:restricted-comment-event:jira` (not added). |
| V-024 | Event payload shape: content id, version, author accountId; latency < 30 s | S2 | answered | 2026-11-22 | Shape answered from docs (above). Latency still to measure live. |
| V-030 | Restriction read path `GET /wiki/rest/api/content/{id}/restriction/byOperation` (§9.4) | S3 | open |  |  |
| V-031 | Restriction write body for `PUT …/restriction`; app can restrict others' pages (§9.4) | S3 | open |  |  |
| V-032 | Scopes `read:/write:content.restriction:confluence` (§7 l.573–574) | S3 | open |  |  |
| V-040 | Rovo reads white text / tags / placeholders on our site (human, Rovo chat) | S4 | open |  |  |
| V-041 | Restricted page disappears from user B's Rovo (human) | S4 | open |  |  |
| V-050 | One app with Confluence + Jira modules; shared KVS (§7 l.380) | S5 | open |  |  |
| V-051 | App can edit others' Jira comment visibility; `Administrators` role exists on demo sites (§8.8, §9.4) | S5 | open |  |  |
| V-060 | `sql` module shape and `migrationRunner.enqueue(...).run()` API (§7 l.427, §10.1) | S6 | answered | 2026-11-22 | `@forge/sql@4` types: `sql.prepare(q).bindParams(...).execute()` → `{rows}`; `migrationRunner.enqueue(name, ddl).run()` → applied names; `executeDDL`. Module: `sql: [{key, engine: mysql}]`, one per app. Limits: one statement per query, no FKs, SELECT 5 s / DML 10 s / DDL 20 s, 1 MiB request, 4 MiB response, 128 MiB on dev installs. |
| V-061 | Queue consumer shape (`function` vs `resolver: {function, method}`), `timeoutSeconds` (§7 l.420) | S6 | answered | 2026-11-22 | `consumer: [{key, queue, function}]` with `@forge/events` v2+ (`resolver:` form is deprecated, v1 only). Consumer `timeoutSeconds` up to 900 (default 55). Handler receives `AsyncEvent{body, jobId, retryContext}`. |
| V-062 | Queue push supports `delayInSeconds` (§9.1) | S6 | answered | 2026-11-22 | Yes: `PushEvent.delayInSeconds` (≤ 15 min). ≤ 50 events / 200 KB per push. Used in `queue/jobs.ts` (`retryDelay` capped at 900). |
| V-063 | Transactions available for the audit hash chain (§10.1) | S6 | answered | 2026-11-22 | Forge SQL: no documented multi-statement transactions (one statement per query). Audit chain serializes on a UNIQUE `prev_hash` and retries on duplicate (D-019). KVS has `transact()` (not needed). |
| V-064 | KVS TTL support for `attrib:*` keys (§10.2) | S6 | answered | 2026-11-22 | Yes: `kvs.set(key, value, {ttl: {value, unit: SECONDS|MINUTES|HOURS|DAYS}})` in `@forge/kvs@2`. Used for debounce, budget, attribution cache. |
| V-070 | `@forge/llm` `list()` model ids; cheapest Claude model (§8.6) | S7 | answered | 2026-11-22 | Docs models page lists active Claude ids incl. `claude-haiku-4-5-20251001` (cheapest), `claude-sonnet-4-6`, `claude-sonnet-5`, `claude-opus-5`. Module `llm: [{key, model: [claude]}]`, once per app; adding it is a major version (admin approval). `chat({model, messages, temperature?, max_completion_tokens?})` → `{choices[{message{content}}], usage}`. Live call still to log (S7). |
| V-071 | `chat()` raw response shape; empty-content behaviour; latency | S7 | open |  |  |
| V-080 | `rovo:mcp` module shape (§7 l.531) | S8 | answered | 2026-11-22 | Docs: `rovo:mcp: [{key, name (≤30 chars), tools: [action keys]}]`, at most one per app, ≤ 50 tools, keys < 64 chars. `forge lint` accepts our module. |
| V-081 | External MCP URL `https://mcp.atlassian.com/forge/<appId>` + admin enablement (§13.1) | S8 | answered | 2026-11-22 | Docs: `https://mcp.atlassian.com/forge/<appId UUID>`; external exposure off by default; admin enables per site in Atlassian Administration → Apps → Sites → Connected apps; clients use OAuth 2.1 consent. |
| V-082 | Atlassian MCP tool names for the Claude Code hook matcher; hook block schema (§13.3) | S8 | open |  |  |
| V-083 | Built-in Rovo agents accept added skills, or Studio only (§12.4) | S8 | open |  |  |
| V-090 | `requestTeamworkGraph` + `read:graph:*` scopes; clean install by site admin (§14) | S9 | open |  |  |
| V-100 | Byline `dynamicProperties` can set title/icon (§7 l.441, §11.1) | S10 | answered | 2026-11-22 | Docs: `dynamicProperties: {function}` exists; handler gets `payload.extension.content.id`, returns `{title, icon, tooltip}`; called on render and after the dialog closes. Implemented in `resolvers/byline.ts`. |
| V-101 | `context.moduleKey` present in resolver context (§8.9) | S10 | open |  |  |
| V-102 | `confluence:contentAction` required props (§7 l.467) | S10 | open |  |  |
| V-103 | UI Kit `UserPicker`, `BarChart`/`DonutChart` exist (§11) | S10 | answered | 2026-11-22 | `@forge/react@12` exports `UserPicker`, `BarChart`, `DonutChart`, `PieChart`, `LineChart`, `ProgressBar`, `DynamicTable`, `Tabs`, `Modal`, `CodeBlock`. |
| V-104 | Detect whether Rovo is activated on the site (§11.3) | S10 | open |  |  |
| V-105 | Rovo action `payload.context` shape for Confluence vs Jira (§9.8) | S10 | answered | 2026-11-22 | Docs (rovo-action): handler gets `payload` = inputs + `context`; `context.confluence{contentId, spaceKey, spaceId, url, resourceType}`, `context.jira{issueKey, issueId, projectKey, …}`, `context.cloudId`, `context.moduleKey`. Return any string/JSON (≤ 5 MB). Parser: `actions/core.ts resolveTarget`. |
| V-110 | Version body: `GET /wiki/api/v2/pages/{id}?version={n}&body-format=storage` (§9.5) | REST | open |  |  |
| V-111 | Confluence user guest indicator field (§9.6) | REST | open |  |  |
| V-112 | Space admins via `GET /wiki/api/v2/spaces/{id}/permissions` `operation.key='administer'` (§9.6) | REST | open |  |  |
| V-113 | Default all-users group names on demo sites (§14) | REST | open |  |  |
| V-114 | Scopes `write:confluence-space`, granular v2 `read:page:confluence` set (§7 l.569–570) | REST | answered | 2026-11-22 | `forge lint` passes with the granular v2 scopes in manifest.yml (page/blogpost/comment/attachment/space/label/restriction). Deploy/install will confirm. |
| V-115 | Multipart attachment upload from `requestConfluence` in Node 22 (§23.8) | REST | partly answered | 2026-11-22 | `@forge/api` RequestInit `body` is `ArrayBuffer | string | URLSearchParams` (no FormData), so `adapters/confluence-attach.ts` builds the multipart body by hand (`PUT /wiki/rest/api/content/{id}/child/attachment`, `X-Atlassian-Token: no-check`). Works against the fake; live upload confirms on the first seed run. |
| V-120 | `@forge/llm` accepts image input; transcription quality (§23.2) | S11 | answered (no) | 2026-11-22 | `@forge/llm` 1.0.10 `interfaces/internal.d.ts`: `Content = string \| ContentPart[]`, `ContentPart = TextPart` (`{type:'text'}` only). No image part exists, so the §23 image-reading add-on can't run on the Forge LLM. Dropped (D-025); D4.LOOKALIKE stays. Recheck if the SDK adds image parts. |
| V-130 | Atlassian API token prefix `ATATT` (Appendix G) | misc | open |  |  |
| V-140 | `filter.ignoreSelf` on Confluence triggers | lint | answered | 2026-11-22 | `forge lint`: "Trigger filtering with ignoreSelf works only with Jira events". Confluence trigger has no filter; the handler drops `selfGenerated: true` and the app's own `atlassianId` (§9.3). |
| V-141 | Manifest shapes `forge lint` enforces | lint | answered | 2026-11-22 | Action `description` ≤ 255 chars; `confluence:spaceSettings` needs `route`; a `scheduledTrigger` key may not equal a function key; SKILL.md should document each tool in `dependencies.tools` (warning). All fixed; lint clean. |
| V-142 | Forge bundler and `tsconfig` | deploy | answered | 2026-11-22 | `noEmit: true` in tsconfig makes Forge's ts-loader fail ("TypeScript emitted no output"). Removed it; `npm run typecheck` passes `--noEmit` itself. |
| V-143 | First deploy + install (dev) | deploy | answered | 2026-11-22 | `forge deploy -e development` → v2.0.0 (eligible for "Runs on Atlassian"). Installed on plainsight-dev in Confluence, then Jira (`forge install -p Jira`): one app, both products (answers V-050 install side). Lifecycle log: `migrations v001_content_state … v006_allowlist` (V-060 confirmed live). |
| V-150 | CQL search `/wiki/rest/api/content/search` as the app | live | answered | 2026-11-22 | Live 401 `Unauthorized; scope does not match` (nightly sweep). Needs `search:confluence`. Replaced with v2 `/wiki/api/v2/spaces/{id}/pages|blogposts?sort=-modified-date` (scopes already granted), so no new scope or re-consent. |
| V-151 | UI Kit renders raw HTML tags | live | answered (no) | 2026-11-22 | Inspect modal crashed: `Error rendering app - encountered unknown component em` (a raw `<em>`). Fixed with UI Kit `Em`; `test/frontend/no-html-tags.test.ts` guards every frontend file. |
| V-152 | Edit a page as the user (strip hidden content) | live | answered | 2026-11-22 | asUser reads work after consent. asUser `PUT /wiki/api/v2/pages/{id}` → `NEEDS_AUTHENTICATION_ERR` with only classic `write:confluence-content`; v1 `PUT /wiki/rest/api/content/{id}` → **410 Gone**. Needs granular `write:page:confluence` + `write:blogpost:confluence` (added; major version, admin approves the upgrade once; fresh installs approve at install). |
