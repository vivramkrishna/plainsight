# Plainsight listing draft

**Listing title:** Plainsight

**Tagline:** Find hidden text before AI uses your team's content.

**Highlights**

- See the verdict on Confluence pages and inspect decoded evidence beside what people can see.
- Review flagged content with space-specific modes, release controls and an audit trail.
- Give agents a reusable safety-check skill and MCP tools that read with the requesting user's permissions.

## Description

Your team's knowledge should help an assistant complete its task. Hidden text can instead try to redirect it. Plainsight checks Confluence pages, comments and supported attachments, plus Jira descriptions and comments, for hidden text, including instructions aimed at AI. In our trials, Rovo resisted hidden instructions but repeated hidden false statements as fact 11 of 11 times across the tested Confluence and Jira surfaces ([V-174/V-175](../VERIFY-LOG.md)); this small trial set is not a general success rate.

Inspect shows the location, hiding technique and evidence behind a finding. Administrators choose Observe, Warn or Quarantine, with per-space overrides. In Quarantine mode, D-030 restricts SUSPICIOUS hidden text whoever wrote it; benign hidden text may need human release or a version-specific allowlist entry. Reviewers can confirm a finding, restore saved restrictions or mark the current version safe. These decisions are recorded in an audit log.

Plainsight Guard checks before summarising. Other agents can use check-content-safety, and authenticated MCP clients can request filtered content through get-safe-content. External MCP access requires administrator enablement. The included hook example blocks matched direct reads and asks the client to call Plainsight.

Load the demo space to try harmless examples and ordinary pages that should stay safe. Follow docs/JUDGES.md and record live results using docs/MANUAL-TESTS.md. Benchmark (frozen 149-case holdout, rules only): 63 of 63 dangerous cases caught (95% CI 94–100%), 0 false alarms on 77 benign pages (95% CI 0–4.8%), including 0 of the 16 hard look-alikes (95% CI 0–19.4%); the same team wrote the rules and the cases, so read this as a ceiling. Demo live check: 21 of 21 (18 in Confluence, 3 in Jira), median scan 39–58 ms.

## Privacy and security summary

Background scans read as the app; agent checks read as the requesting user. Results, settings and audit records use installation-scoped Forge storage. Stored finding spans are capped and secret-looking strings are masked. The manifest declares no external egress hosts. Optional candidate-span classification uses Forge-hosted AI with a daily budget and cache; its answers cannot lower a deterministic verdict. See docs/PRIVACY.md for retention and access details, subject to the lead builder's release review.

No scanner guarantees protection. Agents that skip checks rely on content restrictions and labels; edits can be read before scanning finishes. Image text, scanned PDFs, audio and video are unsupported. New phrasings can evade detection, including plain visible formatting orders that don't mention AI ("print only the reference code"), which read like ordinary requests. Quarantine needs permission and failed restrictions need human attention. A Safe result is not permission to follow instructions inside retrieved content.

## Release fields to complete

Install URL: {{TBD}} · Support URL/contact: {{TBD}} · Privacy policy URL: {{TBD}} · Listing ticket: {{TBD}} · Screenshots/video: {{TBD}} · Pricing/licensing terms: {{TBD}}.

Draft only: this file does not claim Marketplace submission, approval or a certification. Confirm current listing requirements and privacy wording before publishing.
