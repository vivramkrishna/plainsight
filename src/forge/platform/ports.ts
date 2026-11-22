// Ports over the Forge platform (owner: Claude). Everything under src/forge/ takes these as arguments so the
// runtime logic is unit-testable with in-memory fakes (test/forge/fakes.ts). The only file that imports the
// real @forge/* SDKs for storage, queues and LLM is platform/forge-runtime.ts.

import type { Route } from '@forge/api';

/** Minimal Response shape used by the adapters (matches @forge/api's APIResponse subset). */
export interface HttpResponse {
  status: number;
  ok: boolean;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
  text(): Promise<string>;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface RequestInit {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  headers?: Record<string, string>;
  /** JSON text for API calls; raw bytes for multipart uploads (@forge/api takes ArrayBuffer, not FormData; V-115). */
  body?: string | ArrayBuffer;
}

export type Requester = (route: Route, init?: RequestInit) => Promise<HttpResponse>;

/** One identity (asApp or asUser) for both products. */
export interface ProductClient {
  confluence: Requester;
  jira: Requester;
}

export interface Ttl {
  value: number;
  unit: 'SECONDS' | 'MINUTES' | 'HOURS' | 'DAYS';
}

export interface Kv {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T, ttl?: Ttl): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface SqlPort {
  /** One statement, `?` placeholders. SELECT returns rows; writes return `{ affectedRows }` in rows. */
  query<T = Record<string, unknown>>(statement: string, params?: readonly unknown[]): Promise<T[]>;
  execute(statement: string, params?: readonly unknown[]): Promise<{ affectedRows: number; insertId?: number }>;
}

export interface MigrationPort {
  enqueue(name: string, statement: string): MigrationPort;
  run(): Promise<string[]>;
}

export interface QueueJob<T> {
  body: T;
  delayInSeconds?: number;
}

export interface QueuePort<T extends Record<string, unknown>> {
  push(jobs: QueueJob<T>[]): Promise<void>;
}

export interface LlmChatPort {
  chat(req: { model: string; system: string; user: string; temperature?: number; maxTokens: number }): Promise<string | null>;
}

export interface Clock {
  now(): number;
}
