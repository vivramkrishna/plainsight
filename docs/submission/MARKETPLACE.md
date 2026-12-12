# Plainsight on the Atlassian Marketplace

**Decision (11 Dec 2026): list a free, Confluence-only edition.** Atlassian lists Confluence + Jira Forge apps as
paid only, and a listed app can't be shared by install link, which the judges use. So the listed app is a second app
built from the same code with the Jira parts removed: `node scripts/edition-confluence.mjs` writes it to
`editions/confluence/` (see the script header). The judges' Confluence + Jira app (`940c6d1a…`) is untouched.

Images are in [`docs/marketplace/`](../marketplace/), made from the 4K demo recordings by
`video/remotion/Listing.tsx` (rebuild commands at the end). Every text field below is within Atlassian's limit (checked 11 Dec);
the number in brackets is the limit.

## Listing copy (ready to paste)

**App name** (≤ 60): Plainsight

**Tagline** (≤ 130): Find hidden text in Confluence before AI assistants read it and repeat it as fact.

**Highlight 1** · image `shot-1-byline.png`, crop `crop-1-byline-580x330.png`
- Title (≤ 50): See hidden text on every page
- Summary (≤ 220): Plainsight checks pages, blog posts, comments and attachments as they change. A label under the title shows the verdict, and one click shows the hidden line word for word.

**Highlight 2** · image `shot-2-inspect.png`, crop `crop-2-inspect-580x330.png`
- Title: What people see vs what AI reads
- Summary: Inspect shows where the text hides (white text, invisible characters, folded sections, hidden runs in Word files), what readers see, and what an AI assistant reads. Release it, confirm it, or strip it.

**Highlight 3** · image `shot-3-modes.png`, crop `crop-3-modes-580x330.png`
- Title: Observe, Warn or Quarantine, by space
- Summary: Choose a mode for the site and for each space. Quarantine restricts flagged pages until a reviewer looks. Every release, strip and decision goes in an audit log.

**More screenshots** (caption ≤ 220 each)
- `shot-4-guard.png`: Plainsight Guard in Rovo checks a page before it answers, quotes the hidden line, and answers only from what readers can see.
- `shot-5-overview.png`: The console opens on a three-minute guide. One click loads a demo space of harmless example pages.
- `shot-6-history.png`: Strip hidden content saves a new page version, so the old one stays in page history.

**More details** (≤ 1000):

> AI assistants such as Rovo answer from your Confluence pages. A page can hold text people can't see, such as white text, invisible characters or a folded section, and the assistant still reads it. In our tests Rovo repeated hidden false facts as true. Plainsight finds that text, shows it beside what readers see, and acts on it by space: Observe records, Warn labels and notifies, Quarantine restricts the page until a reviewer looks. Agents can check first: the Plainsight Guard agent, a reusable Rovo skill, and MCP tools return a verdict and a safe view with hidden text removed. Everything runs on Atlassian's Forge platform. No data leaves Atlassian. An optional check uses Atlassian's own AI model and can only raise a verdict, never lower it. Limits: text in images and scanned PDFs isn't read, and plain visible orders that don't mention AI can pass as Safe.

**Release summary** (≤ 80): First release: find, inspect and quarantine hidden text in Confluence

**Video:** https://youtu.be/kp0DMqWZqUs (the Codegeist demo; it also shows Jira, which this edition doesn't include. Leave the field empty if that seems confusing.)

**Links**
- Documentation: https://github.com/vivramkrishna/plainsight#readme
- Privacy policy: https://github.com/vivramkrishna/plainsight/blob/main/docs/PRIVACY.md
- Support: https://github.com/vivramkrishna/plainsight/issues
- End-user terms: Atlassian's standard customer agreement for Marketplace apps (pick it in the listing form)

## Permissions (for the reviewer's scope question)

No remote hosts: the manifest declares no `permissions.external`, so nothing is sent outside Atlassian.

| Scopes | Why |
|---|---|
| `storage:app` | Settings, scan results, findings and the audit log (Forge SQL and key-value storage) |
| `read:confluence-content.all`, `read:confluence-content.summary`, `read:page:confluence`, `read:blogpost:confluence`, `read:comment:confluence`, `read:attachment:confluence`, `read:content-details:confluence` | Read pages, blog posts, comments and attachments to scan them |
| `read:confluence-space.summary`, `read:space:confluence`, `read:space.permission:confluence` | List spaces for per-space modes and the existing-content scan |
| `read:confluence-content.permission`, `read:content.restriction:confluence` | Show users only what they can already read; save restrictions before Quarantine changes them |
| `write:content.restriction:confluence` | Quarantine: restrict a flagged page until a reviewer releases it |
| `read:label:confluence`, `write:label:confluence`, `read:confluence-props` | Label flagged and quarantined pages; read training labels that mark teaching material |
| `write:comment:confluence` | Warn mode: add a notice comment on a flagged page |
| `write:page:confluence`, `write:blogpost:confluence`, `write:confluence-content` | Strip hidden content when a user chooses Strip (saved as a new version) |
| `write:confluence-space`, `delete:page:confluence`, `write:attachment:confluence` | Demo data only: create the demo space and its example attachments, and move the demo pages to the trash on "Remove demo data" |
| `read:confluence-user` | Show who added a finding and pick reviewers |

## Privacy and security tab (suggested answers)

- Data storage: only in Forge storage on Atlassian, scoped to the installation. Uninstalling deletes it.
- Data sent outside Atlassian: none. No third parties.
- What is stored: verdicts, short flagged spans (capped, secret-looking strings masked), settings and an audit log. Findings follow the retention setting (default 90 days); see [PRIVACY.md](../PRIVACY.md).
- AI: the optional check uses Forge LLM (Atlassian-hosted), with a daily cap.
- Data residency: follows Confluence's, because all data is in Forge storage.

## Publishing checklist

Sources (researched 11 Dec 2026; re-check before submitting): [listing Forge apps](https://developer.atlassian.com/platform/marketplace/listing-forge-apps/), [approval guidelines](https://developer.atlassian.com/platform/marketplace/app-approval-guidelines/), [creating a listing](https://developer.atlassian.com/platform/marketplace/creating-a-marketplace-listing/), [distribute your apps](https://developer.atlassian.com/platform/forge/distribute-your-apps/), [app compatibility](https://developer.atlassian.com/platform/forge/app-compatibility/), [Runs on Atlassian](https://developer.atlassian.com/platform/marketplace/runs-on-atlassian/).

1. [x] **Partner (vendor) account** (12 Dec: "Vivek Ramakrishna") (human): marketplace.atlassian.com → Manage vendor account → Create vendor. Name ≤ 40, description ≤ 750, logo 144×144 (`logo-144.png` works). One contact must be in the Atlassian Developer Community. (HUMAN-TODO H-04)
2. [ ] **Name check** (human, H-05): search "Plainsight" on the Marketplace and in a trademark search.
3. [x] **Build the edition**: `node scripts/edition-confluence.mjs` (done; lint clean, typecheck clean).
4. [x] **Register it** (12 Dec: app ID `4eb482d4-fa24-496a-b9ed-58b6ce0df25b`): `cd editions/confluence && forge register` (name it `Plainsight`). Then rerun the build script once so the new ID is saved to `editions/confluence.app-id`; commit that file.
5. [x] **Deploy it** (12 Dec: production v2.0.0; Runs on Atlassian eligible) · [x] **Sharing** set (Confluence only): `cd editions/confluence && forge deploy -e production`, then in the developer console: the new app → Distribution → Edit → **Sharing** (not "within organization"), with Confluence only.
6. [x] **Create the listing** (12 Dec; Hero & highlights, `hero-960x600.png`; repo made public so the doc/privacy/issue links work) (human): Manage partner account → Create listing → pick the new app → paste the copy above, upload the images, add the links.
7. [ ] **Privacy and Security tab** (human): use the answers above.
8. [x] **Submit** (12 Dec: review ticket **ECOHELP-196691**, https://ecosystem.atlassian.net/servicedesk/customer/portal/34/ECOHELP-196691, visible only to the submitter; status Waiting for Customer) (human): accept the Marketplace Partner Agreement. Record the review ticket link below and in DEVPOST.md. Review takes about 5–15 business days; a listing in review isn't public.
9. [ ] **Ticket's required actions** (human): (a) Partner Verification, linked ticket ECOHELP-196692 — Identity Information form submitted 12 Dec; (b) Privacy & Security tab on the listing — saved 12 Dec (no egress, data residency Yes with in-scope/out-of-scope lists, security policy = SECURITY.md, GDPR/CCPA No); (c) Security Questionnaire (ticket → Marketplace Security, top right → Forge tab → Submit for Review) — submitted 12 Dec, backed by `SECURITY.md` (GitHub private vulnerability reporting turned on). All three done and confirmed in a ticket comment on 12 Dec. Then a functionality review of about 10 business days.
10. [ ] **Publish** (human): release behavior is manual, so click Publish after approval.
9. Runs on Atlassian badge: applied automatically to Forge apps with no egress; nothing to do.

Review ticket: {{TBD}} · Listing URL: {{TBD}}

## Limits to state honestly

No scanner guarantees protection. Agents that skip checks rely on content restrictions and labels; edits can be read before scanning finishes. Image text, scanned PDFs, audio and video are unsupported. New phrasings can evade detection, including plain visible formatting orders that don't mention AI ("print only the reference code"), which read like ordinary requests. Quarantine needs permission, and failed restrictions need human attention. A Safe result is not permission to follow instructions inside retrieved content.

## Rebuild the images

```bash
cd video
npx remotion still remotion/index.ts ListingLogo ../docs/marketplace/logo-144.png --image-format=png
npx remotion still remotion/index.ts ListingBanner ../docs/marketplace/banner-1120x548.png --image-format=png
npx remotion still remotion/index.ts ListingHero ../docs/marketplace/hero-960x600.png --image-format=png   # hero image (the form asks for 960×600)
npx remotion still remotion/index.ts ListingShot ../docs/marketplace/shot-1-byline.png --image-format=png --props='{"image":"1-byline"}'
```

Screenshot sources are crops of 4K frames from `video/public/clips/` (townhall-byline-inspect 9.6 s and 20 s, spaces-tab 16.5 s, townhall-guard 181 s, console-queue 0.5 s, strip-history 37 s) saved to `video/public/listing/`; the 580×330 crops are ffmpeg crops of those.

Draft only: this file does not claim Marketplace submission or approval.
