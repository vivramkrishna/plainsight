// "Write context logic once" (§5.3 rule 10): every surface (worker, byline, inspect, console, Rovo actions, MCP)
// gets verdicts through these functions. fetchFor() reads an item with a given identity; buildScanContext()
// turns settings + stored state into the engine's ScanContext; runScan() calls the engine with the Forge plug-ins.

import type { ContentRef, LlmPort, RawContent, ScanContext, Trust } from '../shared/types';
import { scanDetailed, type ScanDetailed } from '../engine/index';
import type { Deps } from './deps';
import type { ProductClient } from './platform/ports';
import type { Settings } from './store/settings';
import type { ContentState } from './store/content-state';
import { fetchConfluence, type FetchedContent } from './adapters/confluence';
import { fetchJira } from './adapters/jira';
import { createForgeLlm } from './llm-forge';

const BASE_URL_KEY = 'site:baseUrl';

export async function siteBaseUrl(deps: Pick<Deps, 'kv'>): Promise<string | undefined> {
  return deps.kv.get<string>(BASE_URL_KEY);
}

export async function rememberBaseUrl(deps: Pick<Deps, 'kv'>, url: string | undefined): Promise<void> {
  const m = url ? /^(https:\/\/[^/]+)/.exec(url) : null;
  if (m && (await deps.kv.get<string>(BASE_URL_KEY)) !== m[1]) await deps.kv.set(BASE_URL_KEY, m[1]);
}

export async function fetchFor(deps: Pick<Deps, 'kv'>, client: ProductClient, ref: ContentRef, version?: number): Promise<FetchedContent> {
  if (ref.product === 'jira') return fetchJira(client.jira, ref);
  if (ref.product === 'confluence') {
    const baseUrl = await siteBaseUrl(deps);
    const f = await fetchConfluence(client.confluence, ref, { ...(baseUrl ? { baseUrl: `${baseUrl}/wiki` } : {}), ...(version ? { version } : {}) });
    await rememberBaseUrl(deps, f.raw.ref.url);
    return f;
  }
  return { raw: { ref, format: 'text', readError: 'unsupported' }, labels: [], containerId: ref.id };
}

export function siteHosts(baseUrl: string | undefined): string[] {
  const host = baseUrl ? /^https:\/\/([^/]+)/.exec(baseUrl)?.[1] : undefined;
  return host ? [host.toLowerCase()] : [];
}

export function buildScanContext(settings: Settings, opts: { mode: ScanContext['mode']; trust: Trust; prev?: ContentState; labels: readonly string[]; baseUrl?: string; llm?: boolean }): ScanContext {
  const prev = opts.prev;
  return {
    mode: opts.mode,
    trust: opts.trust,
    ...(prev?.visibleHash && prev.hiddenHash ? { previous: { visibleHash: prev.visibleHash, hiddenHash: prev.hiddenHash, ...(prev.version !== undefined ? { version: prev.version } : {}) } } : {}),
    siteHosts: siteHosts(opts.baseUrl),
    allowHosts: settings.allowHosts,
    spaceLabelsBenign: settings.benignLabels,
    pageLabels: [...opts.labels],
    llmEnabled: opts.llm ?? settings.llmEnabled,
  };
}

export function llmFor(deps: Deps, settings: Settings): LlmPort | undefined {
  if (deps.llm) return deps.llm;
  if (!deps.llmChat || !settings.llmEnabled) return undefined;
  return createForgeLlm({ kv: deps.kv, chat: deps.llmChat, dailyCap: settings.llmDailyCap });
}

export async function runScan(deps: Deps, settings: Settings, raw: RawContent, ctx: ScanContext, opts: { maxLlmCalls?: number } = {}): Promise<ScanDetailed> {
  const llm = llmFor(deps, settings);
  return scanDetailed(raw, ctx, {
    ...(llm ? { llm } : {}),
    ...(deps.explain ? { explain: deps.explain } : {}),
    ...(deps.extractFile ? { extractFile: deps.extractFile } : {}),
    ...(opts.maxLlmCalls !== undefined ? { maxLlmCalls: opts.maxLlmCalls } : {}),
  });
}

/** Run with a deadline; resolves undefined on timeout (the caller enqueues and returns UNKNOWN, §9.8). */
export async function withDeadline<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<undefined>((r) => (timer = setTimeout(() => r(undefined), ms)));
  try {
    return await Promise.race([p, timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}
