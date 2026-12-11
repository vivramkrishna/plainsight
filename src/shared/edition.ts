// Which edition this build is. The judges' app (this repo's manifest) covers Confluence and Jira. The Marketplace
// edition is Confluence only, because Atlassian lists Confluence + Jira Forge apps as paid only (docs/submission/
// MARKETPLACE.md). `node scripts/edition-confluence.mjs` builds that edition and rewrites `jira` to false.
// An object, not a bare constant, so tests can switch it.

export const EDITION: { jira: boolean } = { jira: true };
