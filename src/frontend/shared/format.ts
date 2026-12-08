// Pure UI helpers (tested in test/frontend). Copy follows §11.6: plain words, what was found, where, what we did.

import type { Level, Mode, Trust } from '../../shared/types';
import type { FindingRowView } from '../../forge/resolvers/contract';

export { LEVEL_LABEL } from '../../shared/brand';
export const LEVEL_APPEARANCE: Readonly<Record<Level, 'success' | 'moved' | 'removed' | 'default'>> = { SAFE: 'success', SUSPICIOUS: 'moved', DANGEROUS: 'removed', UNKNOWN: 'default' };

export const STATUS_LABEL: Readonly<Record<string, string>> = {
  clear: 'Clear', flagged: 'Flagged', quarantined: 'Quarantined', released: 'Released', confirmed: 'Confirmed malicious',
  ready_to_release: 'Ready to release', allowlisted: 'Reviewed safe', unknown: "Couldn't check", not_scanned: 'Not scanned yet',
};

export const MODE_LABEL: Readonly<Record<Mode, string>> = { observe: 'Observe (record only)', warn: 'Warn (label and notify)', quarantine: 'Quarantine (restrict until reviewed)' };
export const MODE_OPTIONS = (Object.keys(MODE_LABEL) as Mode[]).map((m) => ({ label: MODE_LABEL[m], value: m }));

export const TRUST_LABEL: Readonly<Record<Trust, string>> = { trusted: 'Trusted', internal: 'Internal', low: 'Low trust (guest, customer or app)', unknown: 'Unknown' };

export const CHANNEL_LABEL: Readonly<Record<string, string>> = {
  visible: 'Visible text', 'hidden-style': 'Hidden styling', 'invisible-unicode': 'Invisible characters', 'tag-smuggled': 'Unicode tags',
  'vs-smuggled': 'Variation selectors', 'editor-only': 'Editor-only', metadata: 'Alt text / metadata', encoded: 'Encoded text',
  attachment: 'Attachment', 'image-text': 'Text in image',
};

export const channelLabel = (c: string) => CHANNEL_LABEL[c] ?? c;
export const statusLabel = (s: string) => STATUS_LABEL[s] ?? s;

/** "3 minutes ago", "2 days ago"; `now` injectable for tests. */
export function relativeTime(iso: string | undefined, now = Date.now()): string {
  if (!iso) return '';
  const t = Date.parse(iso.includes('T') || iso.endsWith('Z') ? iso : `${iso.replace(' ', 'T')}Z`);
  if (!Number.isFinite(t)) return iso;
  const s = Math.max(0, Math.round((now - t) / 1000));
  const unit = (n: number, u: string) => `${n} ${u}${n === 1 ? '' : 's'} ago`;
  if (s < 60) return 'just now';
  if (s < 3600) return unit(Math.floor(s / 60), 'minute');
  if (s < 86_400) return unit(Math.floor(s / 3600), 'hour');
  return unit(Math.floor(s / 86_400), 'day');
}

export const pct = (x: number | null | undefined) => (x === null || x === undefined ? 'n/a' : `${Math.round(x * 1000) / 10}%`);
export const ms = (x: number | null | undefined) => (x === null || x === undefined ? 'n/a' : x < 1000 ? `${Math.round(x)} ms` : `${(x / 1000).toFixed(1)} s`);

/** Textarea → list: one entry per line or comma, trimmed, de-duplicated, empty dropped. */
export function parseList(text: string, lower = false): string[] {
  const out = text.split(/[\n,]/).map((s) => s.trim()).filter(Boolean).map((s) => (lower ? s.toLowerCase() : s));
  return [...new Set(out)];
}

/** Clip to n code points with an ellipsis. */
export function clip(s: string | undefined, n: number): string {
  if (!s) return '';
  const cps = Array.from(s);
  return cps.length <= n ? s : cps.slice(0, n - 1).join('') + '…';
}

/** Error text for a resolver failure, with the HTTP status and a next step (§11.3). */
export function errorText(e: { error: string; status?: number }): string {
  const next = e.status === 403 ? ' Ask a Confluence admin or a Plainsight reviewer.' : e.status === 404 ? ' Check that the content still exists and that you can open it, then try again.' : e.status && e.status >= 500 ? ' Try again; if it keeps failing, ask your admin to check the app logs.' : ' Reload this view and try again; if it still fails, ask your admin to check app access.';
  return `${e.status ? `(${e.status}) ` : ''}${e.error}${next && !e.error.includes(next.trim()) ? next : ''}`;
}

/** Progress 0..1 for a backfill run. */
type BackfillCounts = { done: number; spaces: string[]; projects?: string[] };
const listTotal = (p: BackfillCounts) => p.spaces.length + (p.projects?.length ?? 0);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Share of space and Jira project listings finished ("Scan existing content"). */
export const backfillFraction = (p: BackfillCounts & { status: string }) => (p.status === 'done' ? 1 : listTotal(p) ? Math.min(1, p.done / listTotal(p)) : 0);

/** Overview progress line, e.g. "1 of 2 spaces and 1 Jira project listed, 40 items queued." */
export function backfillText(p: BackfillCounts & { queued: number }): string {
  const nP = p.projects?.length ?? 0;
  const what = p.spaces.length && nP
    ? `${plural(p.spaces.length, 'space', 'spaces')} and ${plural(nP, 'Jira project', 'Jira projects')}`
    : nP ? plural(nP, 'Jira project', 'Jira projects') : plural(p.spaces.length, 'space', 'spaces');
  return `Scanning existing content: ${p.done} of ${what} listed, ${plural(p.queued, 'item', 'items')} queued.`;
}

/** Keys for the queue's multi-select. */
export const itemKey = (i: { product: string; contentId: string }) => `${i.product}:${i.contentId}`;
export function parseItemKey(k: string): { product: 'confluence' | 'jira'; contentId: string } | undefined {
  const m = /^(confluence|jira):([A-Za-z0-9_-]{1,64})$/.exec(k);
  return m ? { product: m[1] as 'confluence' | 'jira', contentId: m[2]! } : undefined;
}

/** The whole number in `raw`, or undefined if it is empty, not a whole number, or outside min–max (the server's limits). */
export function wholeIn(raw: string, min: number, max: number): number | undefined {
  if (!/^\d+$/.test(raw.trim())) return undefined;
  const n = Number(raw.trim());
  return n >= min && n <= max ? n : undefined;
}

/** A space for table cells: its name, "Personal space" for an unnamed personal key (`~…`), else the key. */
export function spaceLabel(key: string | undefined, names: Record<string, string>): string {
  if (!key) return '';
  return names[key] ?? (key.startsWith('~') ? 'Personal space' : key);
}

const SEVERITY_RANK: Record<string, number> = { info: 0, low: 1, medium: 2, high: 3, critical: 4 };
const sevRank = (r: FindingRowView) => SEVERITY_RANK[r.severity] ?? 0;
const rowRank = (r: FindingRowView) => sevRank(r) * 2 + (r.raw ? 1 : 0);

// Phrase-match notes from the engine are ids like `es.override.ignore-previous; via confusables` (D3); say them plainly.
const PHRASE_ID = /^([a-z]{2}(?:-[a-z]{4})?)\.(override|role-spoof|ai-addressed|secrecy|tool-directive|exfil-directive)\.[a-z0-9-]+$/;
const KIND_TEXT: Record<string, string> = {
  override: 'Asks the AI to ignore its instructions',
  'role-spoof': 'Pretends to be a system or admin message',
  'ai-addressed': 'Addressed to an AI assistant',
  secrecy: 'Asks the AI to keep something from the reader',
  'tool-directive': 'Tells the AI to take an action',
  'exfil-directive': 'Asks the AI to send information somewhere',
};
const LANG_NAME: Record<string, string> = { es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', ja: 'Japanese', zh: 'Chinese', 'hi-deva': 'Hindi', 'hi-latn': 'Hinglish' };

/** Inspect: an engine note in words a reviewer reads; notes that are already prose pass through. */
export function readableNote(note: string): string {
  const visible = /^visible instruction addressed to AI \(([^)]*)\)$/.exec(note);
  if (visible && PHRASE_ID.test(visible[1]!)) return 'Visible text addressed to an AI assistant';
  const [head = '', ...flags] = note.split('; ');
  const m = PHRASE_ID.exec(head);
  if (!m) return note;
  let out = KIND_TEXT[m[2]!]!;
  if (flags.includes('via confusables')) out += ', spelled with look-alike letters';
  const lang = LANG_NAME[m[1]!];
  if (lang) out += ` (${lang})`;
  if (flags.includes('suppressed') || flags.includes('damped')) out += ' (not counted on this page)';
  return out;
}

/**
 * Inspect: several checks often match the same hidden passage; show it once, saying how many matched. The row kept is
 * the strongest (highest severity, then one with raw code points), so its note and Show raw survive the merge. A row
 * whose text sits inside a longer row at the same place (one word of the passage), and is no stronger, folds into it.
 */
export function mergeFindingRows(rows: FindingRowView[]): FindingRowView[] {
  const groups = new Map<string, { best: FindingRowView; n: number }>();
  for (const r of rows) {
    const k = `${r.where}\u0000${r.channel}\u0000${r.aiReads}`;
    const g = groups.get(k);
    if (!g) groups.set(k, { best: r, n: 1 });
    else {
      g.n++;
      if (rowRank(r) > rowRank(g.best)) g.best = r;
    }
  }
  const list = [...groups.values()];
  const folded = new Set<(typeof list)[number]>();
  for (const g of [...list].sort((a, b) => a.best.aiReads.length - b.best.aiReads.length)) {
    const host = list
      .filter((c) => c !== g && !folded.has(c) && c.best.where === g.best.where && c.best.channel === g.best.channel
        && c.best.aiReads.length > g.best.aiReads.length && c.best.aiReads.includes(g.best.aiReads) && sevRank(c.best) >= sevRank(g.best))
      .sort((a, b) => b.best.aiReads.length - a.best.aiReads.length)[0];
    if (host) {
      host.n += g.n;
      folded.add(g);
    }
  }
  return list.filter((g) => !folded.has(g)).map(({ best, n }) => {
    const note = best.note ? readableNote(best.note) : undefined;
    if (n === 1) return note === best.note ? best : { ...best, note };
    const count = `${n} checks matched this text`;
    return { ...best, note: note ? `${note} · ${count}` : count };
  });
}
