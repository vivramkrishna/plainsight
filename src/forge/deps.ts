// The dependency bundle every Forge handler builds once per invocation (platform/forge-runtime.ts makes the
// real one; tests build fakes). Handlers stay thin: parse the event, call a function here with Deps.

import type { Explainer, LlmPort } from '../shared/types';
import type { FileExtractor } from '../engine/extract/types';
import type { Clock, Kv, LlmChatPort, MigrationPort, ProductClient, QueuePort, SqlPort } from './platform/ports';
import type { ScanJob, BackfillJob } from './queue/jobs';

export interface Deps {
  kv: Kv;
  db: SqlPort;
  migrations: MigrationPort;
  asApp: ProductClient;
  /** asUser client for the invoking user (actions, resolvers). Undefined in background functions. */
  asUser?: ProductClient;
  scanQueue: QueuePort<ScanJob>;
  backfillQueue: QueuePort<BackfillJob>;
  llmChat?: LlmChatPort;
  clock: Clock;
  /** Optional engine plug-ins (Codex B4 explain.ts, B6 file extractors) wired in forge-runtime.ts when present. */
  explain?: Explainer;
  extractFile?: FileExtractor;
  /** Test hook: replaces the Forge LLM adapter. */
  llm?: LlmPort;
}
