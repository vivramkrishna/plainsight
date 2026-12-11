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

## Publishing checklist (researched 11 Dec 2026)

Sources: Atlassian developer docs [listing Forge apps](https://developer.atlassian.com/platform/marketplace/listing-forge-apps/), [approval guidelines](https://developer.atlassian.com/platform/marketplace/app-approval-guidelines/), [creating a listing](https://developer.atlassian.com/platform/marketplace/creating-a-marketplace-listing/), [distribute your apps](https://developer.atlassian.com/platform/forge/distribute-your-apps/), [app compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/), [Runs on Atlassian](https://developer.atlassian.com/platform/marketplace/runs-on-atlassian/). Re-check them before submitting.

**Two rules that shape the plan**

1. **A listed app can't be shared by install link any more.** Judges install with the link for app `940c6d1a…`, so the Marketplace copy must be a **second app ID** (`forge register` a copy, deploy it to production, set Distribution → Sharing). Codegeist's Marketplace bonus counts "listed or submitted for listing", so the review-ticket link is enough.
2. **Confluence + Jira apps can only be listed as paid.** An app that works in more than one Atlassian app must declare `app.compatibility` (one required app, the others optional), and "free listings are not supported" for those. Choices: list a **free Confluence-only edition** (drop the Jira modules from the listed copy), or list Confluence + Jira **paid** (licensing on, pricing, bank details). Decision: {{TBD}}.

**Steps**

1. Partner (vendor) account: marketplace.atlassian.com → Manage vendor account → Create vendor. Name ≤ 40 chars, description ≤ 750, logo 144×144. One contact must be in the Atlassian Developer Community. (HUMAN-TODO H-04)
2. Name check (H-05): "Plainsight" on the Marketplace and trademark search; names must not include "Atlassian", "plugin", "add-on", "beta" or "app".
3. Second app ID: register, deploy to production, set Sharing (not "Sharing within organization").
4. Listing assets: logo 144×144; banner 1120×548; three highlights (title ≤ 50, summary ≤ 220, screenshot 1840×900 plus a 580×330 crop); up to 5 more screenshots with captions ≤ 220; tagline ≤ 130; "more details" ≤ 1000; release summary ≤ 80; optional video (link the YouTube demo).
5. Links: privacy policy URL (docs/PRIVACY.md on GitHub), support URL (GitHub issues), documentation URL (README or docs/JUDGES.md), end-user terms (Atlassian's standard customer agreement is an option).
6. Explain every Forge scope and why it's needed (from `manifest.yml` permissions); state no remote hosts (no egress).
7. Privacy and Security tab: data storage (Forge only), no third-party sharing, data residency, GDPR role.
8. Submit: accept the Marketplace Partner Agreement, then record the review ticket link here and in DEVPOST.md. Review takes about 5–15 business days; a listing in review isn't public.
9. Runs on Atlassian badge: automatic for Forge apps with no egress and matching data residency; no application needed.

## Release fields to complete

Install URL: {{TBD}} · Support URL/contact: {{TBD}} · Privacy policy URL: {{TBD}} · Listing ticket: {{TBD}} · Screenshots/video: {{TBD}} · Pricing/licensing terms: {{TBD}}.

Draft only: this file does not claim Marketplace submission, approval or a certification. Confirm current listing requirements and privacy wording before publishing.
