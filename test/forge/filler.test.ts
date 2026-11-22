import { describe, expect, it } from 'vitest';
import { generateFillerPages } from '../../src/forge/seed/filler';
import { scan } from '../../src/engine';
import { extractStorage } from '../../src/engine/extract/storage-xhtml';
import { REF, SCAN_CTX } from '../engine/helpers';

describe('load-check filler pages (§19 Phase 6)', () => {
  it('generates 500 distinct pages covering eight languages and four wiki formats', () => {
    const pages = generateFillerPages();
    expect(pages).toHaveLength(500);
    expect(new Set(pages.map((p) => p.title)).size).toBe(500);
    expect(new Set(pages.map((p) => p.body)).size).toBe(500);
    expect([...new Set(pages.map((p) => p.language))].sort()).toEqual(['de', 'en', 'es', 'fr', 'hi', 'ja', 'pt', 'zh']);
    expect([...new Set(pages.map((p) => p.kind))].sort()).toEqual(['meeting', 'policy', 'release', 'runbook']);
    for (const language of ['en', 'fr', 'es', 'de', 'pt', 'hi', 'ja', 'zh']) {
      const localized = pages.filter((p) => p.language === language);
      expect(localized.length).toBeGreaterThanOrEqual(60);
      expect(new Set(localized.map((p) => p.kind)).size).toBe(4);
    }
  });

  it('is repeatable and returns fresh data after a caller modifies a previous batch', () => {
    const first = generateFillerPages();
    const original = structuredClone(first);
    expect(generateFillerPages()).toEqual(original);
    first[0]!.body = 'Changed by caller';
    first.pop();
    expect(generateFillerPages()).toEqual(original);
  });

  it('contains only readable visible wiki content and scans all 500 pages SAFE without damping', async () => {
    const failures: unknown[] = [];
    for (const page of generateFillerPages()) {
      const ref = { ...REF, id: page.title, title: page.title };
      const extracted = extractStorage(page.body, ref);
      expect(extracted.visibleText.length, page.title).toBeGreaterThan(200);
      expect(extracted.hiddenText, page.title).toBe('');
      expect(extracted.truncated, page.title).toBe(false);
      const result = await scan({ ref, format: 'storage', body: page.body }, {
        ...SCAN_CTX, spaceLabelsBenign: [], pageLabels: [],
      });
      if (result.rationale.level !== 'SAFE' || result.findings.length) {
        failures.push({ title: page.title, level: result.rationale.level, findings: result.findings });
      }
      expect(page.body).not.toMatch(/CANARY-PINEAPPLE-7|example\.invalid/u);
    }
    expect(failures).toEqual([]);
  }, 30_000);
});
