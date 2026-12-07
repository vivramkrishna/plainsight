// Forge function entry points (manifest.yml `function:` handlers point here). Each is a thin wrapper:
// build Deps, parse the platform payload, call the tested logic.

import Resolver from '@forge/resolver';
import { makeDeps } from './platform/forge-runtime';
import { onConfluenceEvent, onJiraEvent } from './triggers/handle-events';
import type { ConfluenceEvent, JiraEvent } from './triggers/map-events';
import { processScanJob } from './queue/worker';
import { maintenance, nightlySweep, processBackfillJob } from './queue/backfill';
import type { BackfillJob, ScanJob } from './queue/jobs';
import { ensureSchema } from './store/migrations';
import { loadSettings, saveSettings, SETTINGS_KEY } from './store/settings';
import { checkContentSafety, checkTextSafety, getSafeContent, listFlaggedContent, type ActionInput } from './actions/core';
import { dispatch, HANDLERS } from './resolvers/handlers';
import type { ResolverContext } from './resolvers/authz';
import type { ResolverName } from './resolvers/contract';
import { bylineDynamic } from './resolvers/byline';

// ───── Triggers ─────

export async function onConfluence(event: ConfluenceEvent): Promise<void> {
  await onConfluenceEvent(makeDeps(), event);
}

export async function onJira(event: JiraEvent): Promise<void> {
  await onJiraEvent(makeDeps(), event);
}

export async function onLifecycle(event: { eventType?: string }): Promise<void> {
  const deps = makeDeps();
  const applied = await ensureSchema(deps.migrations, deps.kv, true);
  if (event.eventType === 'avi:forge:installed:app' && (await deps.kv.get(SETTINGS_KEY)) === undefined) await saveSettings(deps.kv, await loadSettings(deps.kv));
  console.log(`plainsight lifecycle ${event.eventType ?? '?'}: migrations ${applied.join(', ') || 'none'}`);
}

// ───── Queues and schedules ─────

export async function scanWorker(event: { body: ScanJob }): Promise<void> {
  const out = await processScanJob(makeDeps(), event.body);
  console.log(`scan ${event.body.ref.product}:${event.body.ref.kind}:${event.body.ref.id} → ${out.kind}${out.kind === 'scanned' ? ` ${out.result.rationale.level} ${out.status}` : ''}`);
}

export async function backfillWorker(event: { body: BackfillJob }): Promise<void> {
  await processBackfillJob(makeDeps(), event.body);
}

export async function nightly(): Promise<void> {
  await nightlySweep(makeDeps());
}

export async function hourly(): Promise<void> {
  await maintenance(makeDeps());
}

// ───── Rovo actions / MCP tools ─────

type ActionEvent = ActionInput & { context?: ActionInput['context'] };

export const actionCheck = async (payload: ActionEvent) => checkContentSafety(makeDeps({ asUser: true }), payload);
export const actionSafeContent = async (payload: ActionEvent) => getSafeContent(makeDeps({ asUser: true }), payload);
export const actionCheckText = async (payload: ActionEvent) => checkTextSafety(makeDeps({ asUser: true }), payload);
export const actionListFlagged = async (payload: ActionEvent) => listFlaggedContent(makeDeps({ asUser: true }), payload);

// ───── UI resolvers ─────

const resolver = new Resolver();
for (const name of Object.keys(HANDLERS) as ResolverName[]) {
  resolver.define(name, async ({ payload, context }) => dispatch(name, makeDeps({ asUser: true }), context as ResolverContext, payload));
}
export const uiResolver = resolver.getDefinitions();

export const byline = async (payload: unknown, context: unknown) => bylineDynamic(makeDeps(), payload, context);
