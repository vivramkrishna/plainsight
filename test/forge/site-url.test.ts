import { describe, expect, it } from 'vitest';
import { siteUrl } from '../../src/forge/adapters/confluence';

// V-190: the MCP answer linked to https://…/wiki/wiki/spaces/… because the base already ended in /wiki.
describe('siteUrl', () => {
  const page = 'https://acme.atlassian.net/wiki/spaces/ENG/pages/1/Runbook';
  it('adds /wiki to a site-root base', () => {
    expect(siteUrl('https://acme.atlassian.net', '/spaces/ENG/pages/1/Runbook')).toBe(page);
    expect(siteUrl('https://acme.atlassian.net/', '/spaces/ENG/pages/1/Runbook')).toBe(page);
  });
  it('does not repeat /wiki when the base or the link already has it', () => {
    expect(siteUrl('https://acme.atlassian.net/wiki', '/spaces/ENG/pages/1/Runbook')).toBe(page);
    expect(siteUrl('https://acme.atlassian.net/wiki/', '/spaces/ENG/pages/1/Runbook')).toBe(page);
    expect(siteUrl('https://acme.atlassian.net', '/wiki/spaces/ENG/pages/1/Runbook')).toBe(page);
  });
  it('keeps absolute links and needs a base for relative ones', () => {
    expect(siteUrl(undefined, page)).toBe(page);
    expect(siteUrl(undefined, '/spaces/ENG/pages/1/Runbook')).toBeUndefined();
    expect(siteUrl('https://acme.atlassian.net', undefined)).toBeUndefined();
  });
});
