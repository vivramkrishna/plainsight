import { afterEach, describe, expect, it } from 'vitest';
import { resolveTarget } from '../../src/forge/actions/core';
import { EDITION } from '../../src/shared/edition';

describe('Confluence-only edition (Marketplace)', () => {
  afterEach(() => {
    EDITION.jira = true;
  });

  it('the judges edition still accepts Jira keys', () => {
    expect(resolveTarget({ issueKey: 'KAN-12' })).toMatchObject({ ok: true, candidates: [{ product: 'jira', id: 'KAN-12' }] });
  });

  it('refuses Jira keys, Jira URLs and the open work item with a plain reason', () => {
    EDITION.jira = false;
    const msg = 'This edition of Plainsight checks Confluence content only, not Jira work items.';
    expect(resolveTarget({ issueKey: 'KAN-12' })).toEqual({ ok: false, message: msg });
    expect(resolveTarget({ contentUrl: 'https://x.atlassian.net/browse/KAN-12' })).toEqual({ ok: false, message: msg });
    expect(resolveTarget({ context: { jira: { issueKey: 'KAN-12' } } })).toEqual({ ok: false, message: msg });
  });

  it('still resolves Confluence content, and its help text drops Jira', () => {
    EDITION.jira = false;
    expect(resolveTarget({ contentId: '123' })).toMatchObject({ ok: true });
    expect(resolveTarget({ contentUrl: 'https://x.atlassian.net/wiki/spaces/ENG/pages/42/T' })).toMatchObject({ ok: true, candidates: [{ id: '42' }] });
    const none = resolveTarget({});
    expect(none).toEqual({ ok: false, message: 'Tell me which page to check: a Confluence page ID or URL.' });
    const badUrl = resolveTarget({ contentUrl: 'https://example.com/x' });
    expect(badUrl).toEqual({ ok: false, message: 'That URL is not a Confluence page/blog URL.' });
  });
});
