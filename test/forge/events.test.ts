import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { describe, expect, it } from 'vitest';
import { eventTime, mapConfluenceEvent, mapConfluenceRemoval, mapJiraEvent } from '../../src/forge/triggers/map-events';
import { onConfluenceEvent, onJiraEvent } from '../../src/forge/triggers/handle-events';
import { saveSettings } from '../../src/forge/store/settings';
import { makeTestDeps } from './fakes';

const confluenceCases = [
  ['created:page', 'page'], ['updated:page', 'page'], ['restored:page', 'page'],
  ['created:blogpost', 'blogpost'], ['updated:blogpost', 'blogpost'], ['restored:blogpost', 'blogpost'],
  ['created:comment', 'footer-comment'], ['updated:comment', 'footer-comment'],
  ['created:attachment', 'attachment'], ['updated:attachment', 'attachment'],
] as const;
const removalCases = ['trashed:page', 'deleted:page', 'trashed:blogpost', 'deleted:blogpost'];
const jiraCases = ['created:issue', 'updated:issue', 'commented:issue'];
const lifecycleCases = ['avi:forge:installed:app', 'avi:forge:upgraded:app'];
const content = { id: 42, title: 'Example', space: { key: 'ENG' }, version: { number: 3 }, container: { id: 10, space: { key: 'ENG' } } };
const issue = { key: 'TEST-7', fields: { project: { key: 'TEST' }, summary: 'Example' } };

describe('manifest event mapping (§9.1, D-028)', () => {
  it('covers every registered product event and explicitly ignores lifecycle events in product mappers', () => {
    const manifest = parse(readFileSync(new URL('../../manifest.yml', import.meta.url), 'utf8')) as { modules: { trigger: { events: string[] }[] } };
    const covered = [...confluenceCases.map(([event]) => `avi:confluence:${event}`), ...removalCases.map((event) => `avi:confluence:${event}`), ...jiraCases.map((event) => `avi:jira:${event}`), ...lifecycleCases];
    expect(manifest.modules.trigger.flatMap((trigger) => trigger.events).sort()).toEqual(covered.sort());
  });
  it.each(confluenceCases)('maps %s to %s with container and version metadata', (event, kind) => {
    const mapped = mapConfluenceEvent({ eventType: `avi:confluence:${event}`, content });
    expect(mapped).toEqual({ product: 'confluence', kind, id: '42', spaceKey: 'ENG', version: 3, title: 'Example', ...(['footer-comment', 'attachment'].includes(kind) ? { parentId: '10' } : {}) });
  });
  it('uses the comment envelope and inline location; inherits the container space', () => {
    expect(mapConfluenceEvent({ eventType: 'avi:confluence:updated:comment', content: { id: 'wrong' }, comment: { id: 9, extensions: { location: 'inline' }, container: { id: 42, space: { key: 'ENG' } } } })).toEqual({ product: 'confluence', kind: 'inline-comment', id: '9', parentId: '42', spaceKey: 'ENG' });
  });
  it('uses the attachment envelope over content', () => {
    expect(mapConfluenceEvent({ eventType: 'avi:confluence:created:attachment', content: { id: 'wrong' }, attachment: { id: 9, container: { id: 42 } } })).toEqual({ product: 'confluence', kind: 'attachment', id: '9', parentId: '42' });
  });
  it.each(removalCases)('routes %s exclusively to removal', (event) => {
    const e = { eventType: `avi:confluence:${event}`, content };
    expect(mapConfluenceRemoval(e)).toBe('42');
    expect(mapConfluenceEvent(e)).toBeUndefined();
  });
  it.each(jiraCases)('maps Jira %s with issue parent for comments', (event) => {
    expect(mapJiraEvent({ eventType: `avi:jira:${event}`, issue, comment: { id: 9 } })).toEqual(event === 'commented:issue'
      ? [{ product: 'jira', kind: 'jira-comment', id: '9', parentId: 'TEST-7', spaceKey: 'TEST', title: 'Comment on TEST-7' }]
      : [{ product: 'jira', kind: 'jira-description', id: 'TEST-7', spaceKey: 'TEST', title: 'Example' }]);
  });
  it.each([...lifecycleCases, 'avi:confluence:updated:space', 'avi:jira:deleted:issue', 'unknown'])('ignores %s in all product mappers', (eventType) => {
    expect(mapConfluenceEvent({ eventType, content })).toBeUndefined();
    expect(mapConfluenceRemoval({ eventType, content })).toBeUndefined();
    expect(mapJiraEvent({ eventType, issue })).toEqual([]);
  });
  it('ignores missing ids and derives the Jira project if fields are omitted', () => {
    expect(mapConfluenceEvent({ eventType: 'avi:confluence:created:page' })).toBeUndefined();
    expect(mapJiraEvent({ eventType: 'avi:jira:updated:issue' })).toEqual([]);
    expect(mapJiraEvent({ eventType: 'avi:jira:commented:issue', issue })).toEqual([]);
    expect(mapJiraEvent({ eventType: 'avi:jira:updated:issue', issue: { key: 'TEST-7' } })).toEqual([{ product: 'jira', kind: 'jira-description', id: 'TEST-7', spaceKey: 'TEST' }]);
  });
  it('uses event timestamps and falls back on invalid/missing dates', () => {
    expect(eventTime({ timestamp: 123 }, 456)).toBe(123);
    expect(eventTime({ eventCreatedDate: '1970-01-01T00:00:01Z' }, 456)).toBe(1000);
    expect(eventTime({ eventCreatedDate: 'invalid' }, 456)).toBe(456);
    expect(eventTime({}, 456)).toBe(456);
  });
});

describe('event handling and trailing-edge debounce (§9.1, §9.3, F-L09)', () => {
  it.each(['confluence', 'jira'])('%s skips self-generated and cached own-account edits', async (product) => {
    const d = makeTestDeps();
    await d.kv.set('app:accountId', 'our-app');
    const invoke = (extra: { selfGenerated?: boolean; atlassianId?: string }) => product === 'confluence'
      ? onConfluenceEvent(d, { eventType: 'avi:confluence:updated:page', content, ...extra })
      : onJiraEvent(d, { eventType: 'avi:jira:updated:issue', issue, ...extra });
    expect(await invoke({ selfGenerated: true })).toBeFalsy();
    expect(await invoke({ atlassianId: 'our-app' })).toBeFalsy();
    expect(d.scanQueue.jobs).toEqual([]);
    expect(await invoke({ atlassianId: 'person' })).toBeTruthy();
    expect(d.scanQueue.jobs).toHaveLength(1);
  });
  it('Jira resolves and caches its own account on a cold invocation', async () => {
    const d = makeTestDeps();
    d.http.on('GET', /^\/wiki\/rest\/api\/user\/current$/, { json: { accountId: 'our-app' } });
    expect(await onJiraEvent(d, { eventType: 'avi:jira:updated:issue', issue, atlassianId: 'our-app' })).toBe(0);
    expect(d.scanQueue.jobs).toEqual([]);
    expect(await d.kv.get('app:accountId')).toBe('our-app');
  });
  it('filters unconfigured Jira projects before queueing', async () => {
    const d = makeTestDeps();
    await saveSettings(d.kv, { jiraProjects: ['OTHER'] });
    expect(await onJiraEvent(d, { eventType: 'avi:jira:updated:issue', issue })).toBe(0);
    expect(d.scanQueue.jobs).toEqual([]);
    expect(d.http.calls).toEqual([]);
  });
  it.each(['confluence', 'jira'])('%s coalesces before the first fire, queues a trailing scan, then opens a new window', async (product) => {
    const d = makeTestDeps();
    await d.kv.set('app:accountId', 'app');
    const start = d.clock.now();
    const invoke = () => product === 'confluence' ? onConfluenceEvent(d, { eventType: 'avi:confluence:updated:page', content, eventCreatedDate: new Date(d.clock.now()).toISOString() }) : onJiraEvent(d, { eventType: 'avi:jira:updated:issue', issue, timestamp: d.clock.now() });
    expect(await invoke()).toBeTruthy();
    d.setNow(start + 1000);
    expect(await invoke()).toBeFalsy();
    d.setNow(start + 6000);
    expect(await invoke()).toBeTruthy();
    d.setNow(start + 20_000);
    expect(await invoke()).toBeFalsy();
    d.setNow(start + 26_000);
    expect(await invoke()).toBeTruthy();
    expect(d.scanQueue.jobs.map((j) => j.delayInSeconds)).toEqual([5, 20, 5]);
    expect(d.scanQueue.jobs.map((j) => j.body.eventAt)).toEqual([start, start + 6000, start + 26_000]);
    expect(d.scanQueue.jobs.every((j) => j.body.reason === 'event' && !('content' in j.body))).toBe(true);
  });
  it('keeps debounce keys separate for issues, comments and products', async () => {
    const d = makeTestDeps();
    await d.kv.set('app:accountId', 'app');
    await onJiraEvent(d, { eventType: 'avi:jira:updated:issue', issue });
    await onJiraEvent(d, { eventType: 'avi:jira:commented:issue', issue, comment: { id: 42 } });
    await onConfluenceEvent(d, { eventType: 'avi:confluence:updated:page', content });
    expect(d.scanQueue.jobs).toHaveLength(3);
  });
  it.each(removalCases)('forgets %s even when authored by our app, preserving unrelated rows', async (event) => {
    const d = makeTestDeps();
    d.db.rows('content_state').push(
      { product: 'confluence', content_id: '42', kind: event.endsWith('blogpost') ? 'blogpost' : 'page' },
      { product: 'confluence', content_id: '9', kind: 'attachment', parent_id: '42' },
      { product: 'confluence', content_id: '8', kind: 'inline-comment', parent_id: '42' },
      { product: 'confluence', content_id: '99', kind: 'page' },
      { product: 'jira', content_id: '42', kind: 'jira-comment' },
    );
    await onConfluenceEvent(d, { eventType: `avi:confluence:${event}`, content, selfGenerated: true });
    expect(d.db.rows('content_state').map((r) => [r.product, r.content_id])).toEqual([['confluence', '99'], ['jira', '42']]);
    expect(d.scanQueue.jobs).toEqual([]);
  });
  it('restores a blog post by queueing its correct kind', async () => {
    const d = makeTestDeps();
    expect(await onConfluenceEvent(d, { eventType: 'avi:confluence:restored:blogpost', content })).toBe(true);
    expect(d.scanQueue.jobs[0]?.body.ref).toMatchObject({ id: '42', kind: 'blogpost' });
  });
  it('ignores unknown events without storage or API side effects', async () => {
    const d = makeTestDeps();
    expect(await onConfluenceEvent(d, { eventType: 'unknown', content })).toBe(false);
    expect(await onJiraEvent(d, { eventType: 'unknown', issue })).toBe(0);
    expect(d.scanQueue.jobs).toEqual([]);
    expect(d.http.calls).toEqual([]);
    expect(d.kv.store.size).toBe(0);
    expect(d.db.log).toEqual([]);
  });
});
