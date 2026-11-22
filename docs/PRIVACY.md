# Privacy

**What Plainsight stores** (Forge SQL and KVS of your installation only):

- Content ids, titles, URLs, space/project keys, version numbers, content hashes, verdicts and reasons.
- Finding evidence: the matched span, capped at 280 characters (a raw code-point preview is capped at 120). Spans that look
  like secrets (AWS keys, JWTs, private-key headers, GitHub/Slack/Atlassian tokens, long hex near "key/token/secret") are
  masked to their first and last four characters before storage.
- Author account ids and a trust level (trusted / internal / low / unknown), scan timings, actions taken, and an append-only audit log.
- Settings (modes, reviewers, AI check toggle and cap, allowed hosts, training labels, retention).

**What it never stores:** page or comment bodies, attachment files, or anything outside your site.

**Where data goes:** nowhere outside Atlassian. The manifest declares no external hosts. The optional AI check uses the
Forge-hosted LLM and sends only short candidate spans, never the user's question (on a very short page one span can be the whole page). Answers are cached in
your installation's KVS; cached AI verdicts contain evidence spans of at most 200 characters and expire after 30 days.

**Retention:** findings, scans and action records become eligible for hourly cleanup after the retention period
(default 90 days, configurable from 7 to 3,650 days). Each run deletes up to 500 old rows per table; a backlog can take longer.
The audit log is append-only and is not purged by retention (it is your record of quarantines and releases). Uninstalling the app deletes its storage (platform behaviour).

**Who sees what:** agents read content with the asking user's permissions; Inspect re-reads the page as the viewer. The admin
console is limited to Confluence admins; release and allowlist actions are checked server-side.

**Strip hidden content:** an owner/author, reviewer or admin initiates and confirms the edit. Plainsight writes a new
Confluence page or blog-post version as that user, subject to their edit permission; history records their name and keeps
the previous version available to restore. The action is audited and a rescan is requested. This does not add body storage
to Forge; page versions remain in Confluence's history.
