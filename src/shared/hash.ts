// Hash helpers. CONTRACT (owner: Claude). node:crypto runs in both the Forge runtime and Node.
import { createHash } from 'node:crypto';
import type { Span } from './types';

export function sha256Hex(input: string | Uint8Array): string {
  return createHash('sha256').update(input).digest('hex');
}

export function sha1Hex(input: string | Uint8Array): string {
  return createHash('sha1').update(input).digest('hex');
}

/** sha256 of the empty string, used for `hiddenHash` when there is no hidden text (§8.1). */
export const EMPTY_SHA256 = sha256Hex('');

/** Stable segment id: first 16 hex of sha1(path + '#' + ordinal) (§8.1 Segment.id). */
export function segmentIdFor(path: string, ordinal: number): string {
  return sha1Hex(`${path}#${ordinal}`).slice(0, 16);
}

/** Finding id: first 16 hex of sha256(ref.id + ruleId + segment.id + span) (§8.1 Finding.id). */
export function findingId(refId: string, ruleId: string, segmentId: string, span: Span): string {
  return sha256Hex(`${refId}\u0000${ruleId}\u0000${segmentId}\u0000${span.start}:${span.end}`).slice(0, 16);
}

/**
 * Deterministic JSON: object keys sorted, no whitespace. Used for the audit hash chain (§10.1)
 * and idempotency keys, so the same value always hashes the same.
 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = sortKeys(v);
    }
    return out;
  }
  return value;
}
