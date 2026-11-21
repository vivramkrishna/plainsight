# Human to-do

Steps only a person can do. The builder keeps working on everything else meanwhile.
Status: `[ ]` open · `[x]` done · `[!]` blocking work right now.

## Day 1 (21 Nov)

- [!] **H-01 Log in the Forge CLI.** Blocks `forge lint`, `forge register`, deploys and every spike.
  1. Optional: update the CLI: `npm install -g @forge/cli@latest` (14.2.0 installed, 15.1.0 available).
  2. Create an API token at https://id.atlassian.com/manage-profile/security/api-tokens → *Create API token* → name it `forge-plainsight`.
  3. Run `forge login`, enter your Atlassian email and paste the token.
  4. Check: `forge whoami` prints your account.
  5. In `~/Work/code/plainsight` run `forge register` and accept the name `plainsight`. It rewrites `app.id` in `manifest.yml`; commit that change (or tell Claude to).
- [ ] **H-02 Dev site.** Run `forge site provision` (or create a free site at https://www.atlassian.com/try) with **Confluence + Jira**, and activate **Rovo** (Admin → Atlassian Administration → Rovo → activate for the site). Write the site URL in `PROJECT_STATUS.md` → Important Context.
- [ ] **H-03 Second clean site** for install tests (same steps as H-02, no apps installed).
- [ ] **H-04 Marketplace partner account:** https://developer.atlassian.com/console/ → *Create partner profile*.
- [ ] **H-05 Name check:** search "Plainsight" on the Atlassian Marketplace, USPTO/EUIPO trademark search, and GitHub. If taken, pick from Undertext / Hidden Ink / Inkcheck; only `PRODUCT_NAME` in `src/shared/brand.ts` changes.
- [ ] **H-06 Advisories:** check https://www.atlassian.com/trust/security/advisories for any native content scanning for injected instructions shipped since August 2026 (kill criterion, §22).

Spike S1 editor steps (pages created through the Confluence editor) are added here at the start of Phase 0.
