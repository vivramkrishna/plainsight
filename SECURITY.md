# Security policy

Plainsight is a Forge app for Confluence Cloud (the Marketplace edition) and Confluence + Jira (the Codegeist edition).
It runs entirely on Atlassian: no servers of its own, no `external.fetch` hosts in the manifest, and all data in Forge
storage scoped to the installation. See [docs/THREAT-MODEL.md](docs/THREAT-MODEL.md) for what an attacker can try and
what stops it, and [docs/PRIVACY.md](docs/PRIVACY.md) for what is stored and for how long.

## Reporting a vulnerability

Please report security problems privately, not in a public issue:

- **GitHub:** this repository's **Security** tab → **Report a vulnerability** (private to the maintainer).
- **Atlassian Marketplace:** reports made through Atlassian's Marketplace security channels reach the same maintainer.

Include the app version, the steps to reproduce, and what an attacker gains. You will get an acknowledgement within
**3 business days**.

Ordinary bugs and feature requests go to [GitHub Issues](https://github.com/vivramkrishna/plainsight/issues).

## Supported versions

Only the latest production version of each edition receives fixes. Forge rolls out minor versions to every
installation automatically, so customers don't need to update by hand.

## How a reported issue is handled

1. **Triage** (within 3 business days): reproduce it, rate severity with CVSS, and record it privately.
2. **Fix** within the timeframe set by Atlassian's
   [Marketplace security bug fix policy](https://developer.atlassian.com/platform/marketplace/security-bugfix-policy/)
   for that severity, then deploy to production.
3. **Notify** Atlassian and affected customers for critical and high issues, using Atlassian's
   [vulnerability notification template](https://developer.atlassian.com/platform/marketplace/app-vulnerability-notification-template/).
4. **Credit** the reporter in the release notes, if they want it.

## Security incidents

If data may have been exposed (for example, a flaw that let one user see another space's findings), the steps follow
Atlassian's [security incident guidelines](https://developer.atlassian.com/platform/marketplace/app-security-incident-management-guidelines/):

1. **Contain:** deploy a fix, or turn off the affected feature with a hotfix; Quarantine mode can be switched to Observe
   from the console.
2. **Assess:** use the app's append-only audit log and Forge logs to find which installations and content were affected.
3. **Notify:** tell Atlassian through the Marketplace partner channels and affected customers without undue delay, with
   what happened, what data was involved and what they should do.
4. **Review:** record the cause and the fix, and add a regression test.

## What the app does to stay safe

- No outbound network calls; the optional AI check uses Atlassian's Forge-hosted model with a daily cap.
- Background scans read as the app; anything an agent asks for is read as that user, so an agent can only check content
  its user can see.
- Stored findings keep short snippets, with secret-looking strings masked; findings follow a retention period
  (default 90 days). Logs hold content IDs and error messages, never tokens or credentials.
- No finding can lower a verdict, and the AI check can only raise one.
- CI runs typecheck, lint, the full test suite, a manifest permission check and a detection benchmark on every push.
