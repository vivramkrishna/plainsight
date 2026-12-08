// Small helpers shared by the SQL repositories.

/** MySQL DATETIME literal (UTC) for a JS timestamp. */
export function toSqlTime(ms: number): string {
  return new Date(ms).toISOString().slice(0, 19).replace('T', ' ');
}

/** Parse a DATETIME column (driver may return a string or a Date) to epoch ms. */
export function fromSqlTime(v: unknown): number | undefined {
  if (v instanceof Date) return v.getTime();
  if (typeof v !== 'string' || !v) return undefined;
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(v) ? v : `${v.replace(' ', 'T')}Z`);
  return Number.isFinite(t) ? t : undefined;
}

/** JSON column: drivers may return parsed JSON or the raw string. */
export function parseJson<T>(v: unknown, fallback: T): T {
  if (v === null || v === undefined) return fallback;
  if (typeof v !== 'string') return v as T;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

/** A whole number from untrusted input (a UI payload, say), else the fallback: LIMIT/OFFSET are interpolated. */
export function intOr(v: unknown, fallback: number): number {
  return Number.isSafeInteger(v) ? (v as number) : fallback;
}

/** Clip to a column width in code points (VARCHAR counts characters). */
export function clip(s: string | undefined | null, max: number): string | null {
  if (s === undefined || s === null) return null;
  const cps = Array.from(s);
  return cps.length <= max ? s : cps.slice(0, max - 1).join('') + '…';
}

/** 26-char sortable id (ULID-like: 10 chars time + 16 random, Crockford base32). */
export function ulid(now: number, rand: () => number = Math.random): string {
  const A = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
  let t = now;
  let time = '';
  for (let i = 0; i < 10; i++) {
    time = A[t % 32]! + time;
    t = Math.floor(t / 32);
  }
  let r = '';
  for (let i = 0; i < 16; i++) r += A[Math.floor(rand() * 32)]!;
  return time + r;
}
