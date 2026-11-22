// HTTP wrapper over requestConfluence / requestJira (§9.7). Always called with a `route` tagged template.
// Maps statuses to typed errors and retries 429 twice inline, honouring Retry-After (capped so a worker never
// sleeps past its budget).

import type { Route } from '@forge/api';
import type { HttpResponse, Requester, RequestInit } from '../platform/ports';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly kind: 'NotFound' | 'Forbidden' | 'RateLimited' | 'Server' | 'BadRequest',
    message: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = kind;
  }
}

export const isNotFound = (e: unknown): e is HttpError => e instanceof HttpError && e.kind === 'NotFound';
export const isForbidden = (e: unknown): e is HttpError => e instanceof HttpError && e.kind === 'Forbidden';
export const isRateLimited = (e: unknown): e is HttpError => e instanceof HttpError && e.kind === 'RateLimited';
export const isRetryable = (e: unknown): boolean => e instanceof HttpError && (e.kind === 'RateLimited' || e.kind === 'Server');

const MAX_INLINE_RETRIES = 2;
const MAX_INLINE_WAIT_S = 5;

export interface HttpOptions {
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function send(req: Requester, route: Route, init: RequestInit = {}, opts: HttpOptions = {}): Promise<HttpResponse> {
  const sleep = opts.sleep ?? defaultSleep;
  for (let attempt = 0; ; attempt++) {
    const json = typeof init.body === 'string';
    const headers = { Accept: 'application/json', ...(json ? { 'Content-Type': 'application/json' } : {}), ...init.headers };
    const res = await req(route, { ...init, headers });
    if (res.ok) return res;
    const retryAfter = parseRetryAfter(res.headers.get('Retry-After'));
    if (res.status === 429 && attempt < MAX_INLINE_RETRIES && (retryAfter ?? 1) <= MAX_INLINE_WAIT_S) {
      await sleep((retryAfter ?? 2 ** attempt) * 1000);
      continue;
    }
    throw await toError(res, route, retryAfter);
  }
}

export async function getJson<T>(req: Requester, route: Route, opts?: HttpOptions): Promise<T> {
  return (await (await send(req, route, { method: 'GET' }, opts)).json()) as T;
}

export async function sendJson<T>(req: Requester, method: 'POST' | 'PUT' | 'DELETE', route: Route, body?: unknown, opts?: HttpOptions): Promise<T | undefined> {
  const res = await send(req, route, { method, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }, opts);
  if (res.status === 204) return undefined;
  const text = await res.text();
  return text ? (JSON.parse(text) as T) : undefined;
}

function parseRetryAfter(v: string | null): number | undefined {
  if (!v) return undefined;
  const n = Number(v);
  if (Number.isFinite(n)) return Math.max(0, n);
  const t = Date.parse(v);
  return Number.isFinite(t) ? Math.max(0, Math.ceil((t - Date.now()) / 1000)) : undefined;
}

async function toError(res: HttpResponse, route: Route, retryAfter?: number): Promise<HttpError> {
  let detail = '';
  try {
    detail = (await res.text()).slice(0, 200);
  } catch {
    /* body unreadable */
  }
  const msg = `${res.status} on ${route.value}${detail ? `: ${detail}` : ''}`;
  if (res.status === 404) return new HttpError(404, 'NotFound', msg);
  if (res.status === 401 || res.status === 403) return new HttpError(res.status, 'Forbidden', msg);
  if (res.status === 429) return new HttpError(429, 'RateLimited', msg, retryAfter);
  if (res.status >= 500) return new HttpError(res.status, 'Server', msg);
  return new HttpError(res.status, 'BadRequest', msg);
}

/** Follow v2 cursor pagination (`_links.next`) up to `maxItems`. `next` must be a relative /wiki path. */
export async function paginate<T>(
  req: Requester,
  first: Route,
  toRoute: (nextPath: string) => Route,
  maxItems: number,
  opts?: HttpOptions,
): Promise<T[]> {
  const out: T[] = [];
  let route: Route | undefined = first;
  while (route && out.length < maxItems) {
    const page: { results?: T[]; _links?: { next?: string } } = await getJson(req, route, opts);
    out.push(...(page.results ?? []));
    const next = page._links?.next;
    route = next ? toRoute(next) : undefined;
  }
  return out.slice(0, maxItems);
}
