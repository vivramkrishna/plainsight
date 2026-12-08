// In-memory fakes for the Forge ports (owner: Claude). FakeSql understands the statement subset the store uses:
// REPLACE/INSERT [IGNORE] … VALUES, SELECT … WHERE/ORDER BY/LIMIT/OFFSET, UPDATE … SET … WHERE, DELETE … WHERE … LIMIT.
import type { Route } from '@forge/api';
import type { Deps } from '../../src/forge/deps';
import type { HttpResponse, Kv, MigrationPort, ProductClient, QueueJob, QueuePort, Requester, RequestInit, SqlPort, Ttl } from '../../src/forge/platform/ports';
import type { BackfillJob, ScanJob } from '../../src/forge/queue/jobs';

type Row = Record<string, unknown>;

const KEYS: Record<string, string[]> = {
  content_state: ['product', 'content_id'],
  findings: ['id', 'content_hash'],
  scans: ['scan_id'],
  actions: ['action_key'],
  audit_log: ['seq'],
  allowlist: ['product', 'content_id', 'content_hash'],
};
const UNIQUE: Record<string, string[][]> = { audit_log: [['prev_hash']] };

export class FakeSql implements SqlPort {
  tables = new Map<string, Row[]>();
  autoInc = new Map<string, number>();
  log: string[] = [];

  rows(table: string): Row[] {
    if (!this.tables.has(table)) this.tables.set(table, []);
    return this.tables.get(table)!;
  }

  async query<T>(statement: string, params: readonly unknown[] = []): Promise<T[]> {
    return this.run(statement, params).rows as T[];
  }

  async execute(statement: string, params: readonly unknown[] = []): Promise<{ affectedRows: number; insertId?: number }> {
    const r = this.run(statement, params);
    return { affectedRows: r.affected, ...(r.insertId !== undefined ? { insertId: r.insertId } : {}) };
  }

  private run(sqlText: string, params: readonly unknown[]): { rows: Row[]; affected: number; insertId?: number } {
    const s = sqlText.replace(/\s+/g, ' ').trim();
    this.log.push(s);
    const p = [...params];
    let m: RegExpExecArray | null;
    if ((m = /^(REPLACE|INSERT(?: IGNORE)?) INTO (\w+) \(([^)]+)\) VALUES (.+)$/i.exec(s))) {
      const [, verb, table, colList] = m;
      const cols = colList!.split(',').map((c) => c.trim());
      const groups = (m[4]!.match(/\([^)]*\)/g) ?? []).length;
      let affected = 0;
      let insertId: number | undefined;
      for (let g = 0; g < groups; g++) {
        const row: Row = {};
        for (const c of cols) row[c] = p.shift();
        if (table === 'audit_log' && row.seq === undefined) {
          const n = (this.autoInc.get(table) ?? 0) + 1;
          row.seq = n;
          insertId = n;
        }
        const rows = this.rows(table!);
        const key = KEYS[table!] ?? [];
        const same = (a: Row) => key.length > 0 && key.every((k) => a[k] === row[k]);
        for (const u of UNIQUE[table!] ?? []) if (rows.some((a) => u.every((k) => a[k] === row[k]))) throw new Error(`Duplicate entry for ${u.join(',')} (1062)`);
        const i = rows.findIndex(same);
        if (i >= 0) {
          if (/^INSERT IGNORE/i.test(verb!)) continue;
          if (/^INSERT/i.test(verb!)) throw new Error('Duplicate entry (1062)');
          rows[i] = row;
        } else rows.push(row);
        if (table === 'audit_log') this.autoInc.set(table, row.seq as number);
        affected++;
      }
      return { rows: [], affected, ...(insertId !== undefined ? { insertId } : {}) };
    }
    if ((m = /^SELECT (.+?) FROM (\w+)(?: WHERE (.+?))?(?: GROUP BY \w+)?(?: ORDER BY (.+?))?(?: LIMIT (\d+)(?: OFFSET (\d+))?)?$/i.exec(s))) {
      const [, what, table, where, order, limit, offset] = m;
      let rows = this.rows(table!).filter(this.pred(where, p));
      if (order) rows = sortRows(rows, order);
      if (offset) rows = rows.slice(Number(offset));
      if (limit) rows = rows.slice(0, Number(limit));
      if (/^COUNT\(\*\) AS (\w+)$/i.test(what!)) return { rows: [{ [/AS (\w+)/i.exec(what!)![1]!]: rows.length }], affected: 0 };
      if (what!.trim() === '*') return { rows: rows.map((r) => ({ ...r })), affected: 0 };
      const cols = what!.split(',').map((c) => c.trim());
      return { rows: rows.map((r) => Object.fromEntries(cols.map((c) => [c, r[c]]))), affected: 0 };
    }
    if ((m = /^UPDATE (\w+) SET (.+?) WHERE (.+)$/i.exec(s))) {
      const [, table, sets, where] = m;
      const assigns = sets!.split(',').map((a) => a.trim().split(/\s*=\s*/));
      const values = assigns.map(([, v]) => (v === '?' ? p.shift() : v === 'NULL' ? null : v));
      const match = this.pred(where, p);
      let affected = 0;
      for (const r of this.rows(table!)) {
        if (!match(r)) continue;
        assigns.forEach(([c], i) => (r[c!] = values[i]));
        affected++;
      }
      return { rows: [], affected };
    }
    if ((m = /^DELETE FROM (\w+)(?: WHERE (.+?))?(?: LIMIT (\d+))?$/i.exec(s))) {
      const [, table, where, limit] = m;
      const match = this.pred(where, p);
      const rows = this.rows(table!);
      let n = 0;
      const max = limit ? Number(limit) : Infinity;
      this.tables.set(table!, rows.filter((r) => (n < max && match(r) ? (n++, false) : true)));
      return { rows: [], affected: n };
    }
    throw new Error(`FakeSql: unsupported statement: ${s.slice(0, 120)}`);
  }

  private pred(where: string | undefined, p: unknown[]): (r: Row) => boolean {
    if (!where) return () => true;
    const conds = where.split(/ AND /i).map((part) => {
      const ors = (/^\(.*\)$/.test(part) && !/^\(\?/.test(part) ? part.slice(1, -1) : part).split(/ OR /i).map((c) => this.cond(c.trim(), p));
      return (r: Row) => ors.some((f) => f(r));
    });
    return (r) => conds.every((f) => f(r));
  }

  private cond(c: string, p: unknown[]): (r: Row) => boolean {
    let m: RegExpExecArray | null;
    if ((m = /^(\w+) IS NULL$/i.exec(c))) return (r) => r[m![1]!] === null || r[m![1]!] === undefined;
    if ((m = /^(\w+) IS NOT NULL$/i.exec(c))) return (r) => r[m![1]!] !== null && r[m![1]!] !== undefined;
    if ((m = /^(\w+) IN \(([^)]+)\)$/i.exec(c))) {
      const n = m[2]!.split(',').length;
      const vals = p.splice(0, n);
      const col = m[1]!;
      return (r) => vals.includes(r[col]);
    }
    if ((m = /^(\w+) (=|<>|<|>|>=|<=) \?$/.exec(c))) {
      const [, col, op] = m;
      const v = p.shift();
      return (r) => {
        const a = r[col!] as never;
        switch (op) {
          case '=': return a === v;
          case '<>': return a !== v;
          case '<': return a < (v as never);
          case '>': return a > (v as never);
          case '>=': return a >= (v as never);
          default: return a <= (v as never);
        }
      };
    }
    throw new Error(`FakeSql: unsupported condition: ${c}`);
  }
}

function sortRows(rows: Row[], order: string): Row[] {
  const keys = order.split(',').map((o) => {
    const [col, dir] = o.trim().split(/\s+/);
    return { col: col!, desc: /desc/i.test(dir ?? '') };
  });
  return [...rows].sort((a, b) => {
    for (const k of keys) {
      const x = a[k.col] as never;
      const y = b[k.col] as never;
      if (x === y) continue;
      return (x < y ? -1 : 1) * (k.desc ? -1 : 1);
    }
    return 0;
  });
}

export class FakeKv implements Kv {
  store = new Map<string, unknown>();
  ttls = new Map<string, Ttl>();
  async get<T>(key: string) {
    return this.store.get(key) as T | undefined;
  }
  async set<T>(key: string, value: T, ttl?: Ttl) {
    this.store.set(key, structuredClone(value));
    if (ttl) this.ttls.set(key, ttl);
  }
  async delete(key: string) {
    this.store.delete(key);
  }
}

export class FakeQueue<T extends Record<string, unknown>> implements QueuePort<T> {
  jobs: QueueJob<T>[] = [];
  async push(jobs: QueueJob<T>[]) {
    this.jobs.push(...jobs.map((j) => structuredClone(j)));
  }
}

export class FakeMigrations implements MigrationPort {
  names: string[] = [];
  runs = 0;
  enqueue(name: string) {
    this.names.push(name);
    return this;
  }
  async run() {
    this.runs++;
    return [...new Set(this.names)];
  }
}

export interface Call {
  method: string;
  path: string;
  body?: unknown;
}

type RouteHandler = (call: Call) => { status?: number; json?: unknown; bytes?: Uint8Array; headers?: Record<string, string> } | undefined;

/** A request router: register handlers by method + path regex; unmatched requests 404. */
export class FakeHttp {
  calls: Call[] = [];
  private handlers: { method: string; re: RegExp; fn: RouteHandler }[] = [];
  on(method: string, re: RegExp, fn: RouteHandler | { status?: number; json?: unknown; bytes?: Uint8Array }): this {
    this.handlers.unshift({ method, re, fn: typeof fn === 'function' ? fn : () => fn });
    return this;
  }
  requester: Requester = async (route: Route, init?: RequestInit) => {
    const call: Call = { method: init?.method ?? 'GET', path: route.value, ...(typeof init?.body === 'string' ? { body: JSON.parse(init.body) } : init?.body ? { body: init.body } : {}) };
    this.calls.push(call);
    for (const h of this.handlers) {
      if (h.method !== call.method || !h.re.test(call.path)) continue;
      const r = h.fn(call);
      if (r) return response(r.status ?? 200, r.json, r.bytes, r.headers);
    }
    return response(404, { message: 'not found' });
  };
  client(): ProductClient {
    return { confluence: this.requester, jira: this.requester };
  }
}

function response(status: number, json?: unknown, bytes?: Uint8Array, headers: Record<string, string> = {}): HttpResponse {
  const text = json === undefined ? '' : JSON.stringify(json);
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (n: string) => headers[n.toLowerCase()] ?? headers[n] ?? null },
    json: async () => (json === undefined ? null : JSON.parse(text)),
    text: async () => text,
    arrayBuffer: async () => (bytes ?? new TextEncoder().encode(text)).slice().buffer as ArrayBuffer,
  };
}

export interface TestDeps extends Deps {
  kv: FakeKv;
  db: FakeSql;
  migrations: FakeMigrations;
  scanQueue: FakeQueue<ScanJob>;
  backfillQueue: FakeQueue<BackfillJob>;
  http: FakeHttp;
  userHttp: FakeHttp;
  setNow(ms: number): void;
}

export function makeTestDeps(over: Partial<Deps> = {}): TestDeps {
  let now = Date.parse('2026-12-03T10:00:00Z');
  const http = new FakeHttp();
  const userHttp = new FakeHttp();
  return {
    kv: new FakeKv(),
    db: new FakeSql(),
    migrations: new FakeMigrations(),
    asApp: http.client(),
    asUser: userHttp.client(),
    scanQueue: new FakeQueue<ScanJob>(),
    backfillQueue: new FakeQueue<BackfillJob>(),
    clock: { now: () => now },
    http,
    userHttp,
    setNow: (ms: number) => (now = ms),
    ...over,
  } as unknown as TestDeps;
}

/** Register a Confluence page (v2 shape) on a FakeHttp. */
export function servePage(http: FakeHttp, p: { id: string; title?: string; body: string; version?: number; authorId?: string; spaceId?: string; spaceKey?: string; labels?: string[] }): void {
  http.on('GET', new RegExp(`^/wiki/api/v2/pages/${p.id}\\?body-format=storage`), {
    json: { id: p.id, title: p.title ?? `Page ${p.id}`, spaceId: p.spaceId ?? '100', version: { number: p.version ?? 1, authorId: p.authorId ?? 'user-1' }, body: { storage: { value: p.body } }, _links: { webui: `/spaces/${p.spaceKey ?? 'TEST'}/pages/${p.id}`, base: 'https://acme.atlassian.net/wiki' } },
  });
  http.on('GET', new RegExp(`^/wiki/api/v2/pages/${p.id}$`), { json: { id: p.id } });
  http.on('GET', new RegExp(`^/wiki/api/v2/pages/${p.id}/labels`), { json: { results: (p.labels ?? []).map((name) => ({ name })) } });
  http.on('GET', new RegExp(`^/wiki/api/v2/spaces/${p.spaceId ?? '100'}$`), { json: { id: p.spaceId ?? '100', key: p.spaceKey ?? 'TEST' } });
}
