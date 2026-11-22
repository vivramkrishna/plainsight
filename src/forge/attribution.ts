// Version attribution (§9.5): find the earliest of the last 10 page versions whose content already holds the top
// finding's text, and name that version's author. Best effort with a 20 s budget; results cached per version.

import type { ContentRef, Provenance, ScanResult, Segment } from '../shared/types';
import { SEVERITY_ORDER } from '../shared/types';
import { sha256Hex } from '../shared/hash';
import { extract } from '../engine/index';
import { DEFAULT_LIMITS } from '../engine/extract/types';
import type { Deps } from './deps';
import { listPageVersions } from './adapters/confluence';
import { fetchFor } from './scan-service';

const BUDGET_MS = 20_000;

/** The text to look for in older versions: the stored form of the top finding (encoded form for decoded payloads). */
export function needleFor(result: ScanResult, segments: readonly Segment[]): string | undefined {
  const top = result.findings.find((f) => SEVERITY_ORDER[f.severity] > 1 && f.family !== 'D8') ?? result.findings.find((f) => SEVERITY_ORDER[f.severity] > 0 && f.family !== 'D8');
  if (!top) return undefined;
  let seg = segments.find((s) => s.id === top.segmentId);
  if (!seg) return top.matched;
  if (!seg.derivedFrom) return top.matched.length >= 4 ? top.matched : undefined;
  let span = seg.derivedFrom.span;
  for (let guard = 0; seg?.derivedFrom && guard < 3; guard++) {
    span = seg.derivedFrom.span;
    seg = segments.find((s) => s.id === seg!.derivedFrom!.segmentId);
  }
  return seg ? seg.text.slice(span.start, span.end) : undefined;
}

export async function attribute(deps: Deps, ref: ContentRef, result: ScanResult, segments: readonly Segment[]): Promise<Partial<Provenance> | undefined> {
  const needle = needleFor(result, segments);
  if (!needle) return undefined;
  const started = deps.clock.now();
  const versions = await listPageVersions(deps.asApp.confluence, ref.id, 10);
  if (!versions.length) return undefined;
  const ordered = [...versions].sort((a, b) => a.number - b.number);
  const key = sha256Hex(needle).slice(0, 16);
  let earliest: (typeof ordered)[number] | undefined;
  // Walk newest → oldest; stop at the first version that lacks the needle.
  for (const v of [...ordered].reverse()) {
    if (deps.clock.now() - started >= BUDGET_MS) return undefined;
    const cacheKey = `attrib:${ref.id}:${v.number}:${key}`;
    let has = await deps.kv.get<boolean>(cacheKey);
    if (has === undefined) {
      const f = await fetchFor(deps, deps.asApp, ref, v.number);
      if (f.raw.readError) return undefined; // an unreadable boundary cannot establish the introducing author
      const ex = extract(f.raw, DEFAULT_LIMITS);
      has = ex.segments.some((s) => s.text.includes(needle) || (s.rawText?.includes(needle) ?? false));
      await deps.kv.set(cacheKey, has, { value: 7, unit: 'DAYS' });
    }
    if (!has) break;
    earliest = v;
  }
  if (!earliest || deps.clock.now() - started >= BUDGET_MS) return undefined;
  const beforeWindow = earliest.number === ordered[0]!.number && versions.length >= 10;
  return {
    ...(earliest.authorId ? { authorAccountId: earliest.authorId } : {}),
    version: earliest.number,
    ...(beforeWindow ? { authorName: `before version ${earliest.number}` } : {}),
  };
}
