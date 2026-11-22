// The only place the Forge storage / queue / LLM SDKs are bound (ports.ts explains why). Each handler calls
// makeDeps() once per invocation.

import api from '@forge/api';
import { kvs } from '@forge/kvs';
import sql, { migrationRunner } from '@forge/sql';
import { Queue } from '@forge/events';
import { chat } from '@forge/llm';
import type { Deps } from '../deps';
import type { HttpResponse, Kv, LlmChatPort, MigrationPort, ProductClient, QueuePort, Requester, SqlPort } from './ports';
import type { BackfillJob, ScanJob } from '../queue/jobs';
import { ENGINE_PLUGINS } from '../engine-plugins';


const kv: Kv = {
  get: (key) => kvs.get(key),
  set: (key, value, ttl) => kvs.set(key, value, ttl ? { ttl } : undefined),
  delete: (key) => kvs.delete(key),
};

const db: SqlPort = {
  async query<T>(statement: string, params: readonly unknown[] = []) {
    const r = await sql.prepare<T>(statement).bindParams(...params).execute();
    return r.rows as T[];
  },
  async execute(statement: string, params: readonly unknown[] = []) {
    const r = await sql.prepare<{ affectedRows: number; insertId: number }>(statement).bindParams(...params).execute();
    const rows = r.rows as unknown as { affectedRows?: number; insertId?: number };
    return { affectedRows: Number(rows?.affectedRows ?? 0), ...(rows?.insertId !== undefined ? { insertId: Number(rows.insertId) } : {}) };
  },
};

function migrations(): MigrationPort {
  const wrap = (r: typeof migrationRunner): MigrationPort => ({ enqueue: (n, s) => wrap(r.enqueue(n, s)), run: () => r.run() });
  return wrap(migrationRunner);
}

function queue<T extends Record<string, unknown>>(key: string): QueuePort<T> {
  const q = new Queue({ key });
  return { push: async (jobs) => void (await q.push(jobs.map((j) => ({ body: j.body, ...(j.delayInSeconds ? { delayInSeconds: j.delayInSeconds } : {}) })))) };
}

const toReq = (fn: (r: Parameters<Requester>[0], init?: Parameters<Requester>[1]) => Promise<unknown>): Requester => async (r, init) => (await fn(r, init)) as HttpResponse;

export const asAppClient = (): ProductClient => {
  const a = api.asApp();
  return { confluence: toReq((r, i) => a.requestConfluence(r, i as never)), jira: toReq((r, i) => a.requestJira(r, i as never)) };
};
/** Logs the method and path (never the body) of an asUser call the platform refuses, then rethrows. */
const logged = (product: string, req: Requester): Requester => async (r, init) => {
  try {
    return await req(r, init);
  } catch (e) {
    const name = (e as Error)?.name ?? 'Error';
    console.warn(`asUser ${product} ${init?.method ?? 'GET'} ${r.value.split('?')[0]} failed: ${name}`);
    throw e;
  }
};

export const asUserClient = (): ProductClient => {
  const u = api.asUser();
  return {
    confluence: logged('confluence', toReq((r, i) => u.requestConfluence(r, i as never))),
    jira: logged('jira', toReq((r, i) => u.requestJira(r, i as never))),
  };
};

const llmChat: LlmChatPort = {
  async chat(req) {
    const res = await chat({
      model: req.model,
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
      ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
      max_completion_tokens: req.maxTokens,
    });
    const content = res.choices?.[0]?.message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) return content.map((p) => (p.type === 'text' ? p.text : '')).join('');
    return null;
  },
};

export function makeDeps(opts: { asUser?: boolean } = {}): Deps {
  return {
    kv,
    db,
    migrations: migrations(),
    asApp: asAppClient(),
    ...(opts.asUser ? { asUser: asUserClient() } : {}),
    scanQueue: queue<ScanJob>('scan-queue'),
    backfillQueue: queue<BackfillJob>('backfill-queue'),
    llmChat,
    clock: { now: () => Date.now() },
    ...ENGINE_PLUGINS,
  };
}
