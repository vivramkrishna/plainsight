# Verify log

Each `⚠ VERIFY` item from the build plan: what was tried, the raw response shape, the answer, and the date.
Sanitized raw responses go in `test/fixtures/api/`. Status: `open` · `answered` · `blocked (reason)`.

| # | Item (plan §) | Spike | Status | Date | Answer / evidence |
|---|---|---|---|---|---|
| V-000 | `forge lint` runs offline | setup | blocked (needs `forge login`) | 2026-11-21 | Forge CLI 14.2.0: `forge lint` → `Error: UserNotFoundError`. Lint needs a logged-in CLI. CLI 15.1.0 is available. See HUMAN-TODO H-01. |
| V-001 | `forge lint` passes on the stub manifest (§7) | setup | answered | 2026-11-22 | Placeholder id rejected (appId must be a v4 UUID). After `forge register` (app `940c6d1a-28ef-4cbe-a5ff-06603fe6c2ff`, developer space "Vivek", environments production/staging/development): `forge lint` → "No issues found" (CLI 14.2.0). |
| V-002 | Runtime name `nodejs24.x` accepted (D-001) | setup | open (lint passes) | 2026-11-22 | `forge lint` accepts `nodejs24.x` with no issues, but lint may not check runtime names; manifest stays `nodejs22.x` until a deploy confirms it. |
| V-010 | White/coloured text survives in `storage` and `atlas_doc_format` (kill criterion) | S1 | open |  |  |
| V-011 | Tag chars, VS runs, ZW binary, bidi survive both formats | S1 | open |  |  |
| V-012 | Default body text colour `#172B4D` in storage/ADF (§8.4 D2) | S1 | open |  |  |
| V-013 | Panel/info/note/warning/tip default backgrounds (§8.5) | S1 | open |  |  |
| V-014 | `<ac:placeholder>` / ADF `placeholder` kept on publish; image alt/title kept | S1 | open |  |  |
| V-015 | HTML comments kept in storage (`D2.HTML_COMMENT`) | S1 | open |  |  |
| V-020 | Event names: `avi:confluence:created|updated:page|blogpost` | S2 | open |  |  |
| V-021 | `avi:confluence:created:comment`, `updated:comment` exist (§7 l.393–394) | S2 | open |  |  |
| V-022 | `avi:confluence:created|updated:attachment` exist (§7 l.395–396) | S2 | open |  |  |
| V-023 | Jira: `avi:jira:commented:issue` vs `avi:jira:updated:comment` (§7 l.402) | S2 | open |  |  |
| V-024 | Event payload shape: content id, version, author accountId; latency < 30 s | S2 | open |  |  |
| V-030 | Restriction read path `GET /wiki/rest/api/content/{id}/restriction/byOperation` (§9.4) | S3 | open |  |  |
| V-031 | Restriction write body for `PUT …/restriction`; app can restrict others' pages (§9.4) | S3 | open |  |  |
| V-032 | Scopes `read:/write:content.restriction:confluence` (§7 l.573–574) | S3 | open |  |  |
| V-040 | Rovo reads white text / tags / placeholders on our site (human, Rovo chat) | S4 | open |  |  |
| V-041 | Restricted page disappears from user B's Rovo (human) | S4 | open |  |  |
| V-050 | One app with Confluence + Jira modules; shared KVS (§7 l.380) | S5 | open |  |  |
| V-051 | App can edit others' Jira comment visibility; `Administrators` role exists on demo sites (§8.8, §9.4) | S5 | open |  |  |
| V-060 | `sql` module shape and `migrationRunner.enqueue(...).run()` API (§7 l.427, §10.1) | S6 | open |  |  |
| V-061 | Queue consumer shape (`function` vs `resolver: {function, method}`), `timeoutSeconds` (§7 l.420) | S6 | open |  |  |
| V-062 | Queue push supports `delayInSeconds` (§9.1) | S6 | open |  |  |
| V-063 | Transactions available for the audit hash chain (§10.1) | S6 | open |  |  |
| V-064 | KVS TTL support for `attrib:*` keys (§10.2) | S6 | open |  |  |
| V-070 | `@forge/llm` `list()` model ids; cheapest Claude model (§8.6) | S7 | open |  |  |
| V-071 | `chat()` raw response shape; empty-content behaviour; latency | S7 | open |  |  |
| V-080 | `rovo:mcp` module shape (§7 l.531) | S8 | open |  |  |
| V-081 | External MCP URL `https://mcp.atlassian.com/forge/<appId>` + admin enablement (§13.1) | S8 | open |  |  |
| V-082 | Atlassian MCP tool names for the Claude Code hook matcher; hook block schema (§13.3) | S8 | open |  |  |
| V-083 | Built-in Rovo agents accept added skills, or Studio only (§12.4) | S8 | open |  |  |
| V-090 | `requestTeamworkGraph` + `read:graph:*` scopes; clean install by site admin (§14) | S9 | open |  |  |
| V-100 | Byline `dynamicProperties` can set title/icon (§7 l.441, §11.1) | S10 | open |  |  |
| V-101 | `context.moduleKey` present in resolver context (§8.9) | S10 | open |  |  |
| V-102 | `confluence:contentAction` required props (§7 l.467) | S10 | open |  |  |
| V-103 | UI Kit `UserPicker`, `BarChart`/`DonutChart` exist (§11) | S10 | open |  |  |
| V-104 | Detect whether Rovo is activated on the site (§11.3) | S10 | open |  |  |
| V-105 | Rovo action `payload.context` shape for Confluence vs Jira (§9.8) | S10 | open |  |  |
| V-110 | Version body: `GET /wiki/api/v2/pages/{id}?version={n}&body-format=storage` (§9.5) | REST | open |  |  |
| V-111 | Confluence user guest indicator field (§9.6) | REST | open |  |  |
| V-112 | Space admins via `GET /wiki/api/v2/spaces/{id}/permissions` `operation.key='administer'` (§9.6) | REST | open |  |  |
| V-113 | Default all-users group names on demo sites (§14) | REST | open |  |  |
| V-114 | Scopes `write:confluence-space`, granular v2 `read:page:confluence` set (§7 l.569–570) | REST | open |  |  |
| V-115 | Multipart attachment upload from `requestConfluence` in Node 22 (§23.8) | REST | open |  |  |
| V-120 | `@forge/llm` accepts image input; transcription quality (§23.2) | S11 | open |  |  |
| V-130 | Atlassian API token prefix `ATATT` (Appendix G) | misc | open |  |  |
