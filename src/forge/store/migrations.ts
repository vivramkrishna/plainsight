// Forge SQL schema (§10.1). CONTRACT (owner: Claude): Codex's store CRUD builds against these tables.
// Append new migrations at the end; never edit a shipped one (the runner records names it has applied).
// Forge SQL rules: one statement per query, no foreign keys. Indexes are declared inline (KEY …) so each table is
// one statement. audit_log.prev_hash is UNIQUE: two writers racing on the chain head can't both append (§10.1).

import type { Kv, MigrationPort } from '../platform/ports';

export const MIGRATIONS: readonly { name: string; ddl: string }[] = [
  {
    name: 'v001_content_state',
    ddl: `CREATE TABLE IF NOT EXISTS content_state (
  product VARCHAR(16) NOT NULL,
  content_id VARCHAR(64) NOT NULL,
  kind VARCHAR(24) NOT NULL,
  parent_id VARCHAR(64),
  space_key VARCHAR(255),
  title VARCHAR(512),
  url VARCHAR(1024),
  version INT,
  level VARCHAR(12) NOT NULL,
  status VARCHAR(20) NOT NULL,
  reasons JSON,
  headline VARCHAR(255),
  content_hash CHAR(64),
  visible_hash CHAR(64),
  hidden_hash CHAR(64),
  engine_version VARCHAR(16),
  author_id VARCHAR(128),
  author_trust VARCHAR(10),
  restriction_snapshot JSON,
  notify_comment_id VARCHAR(64),
  first_flagged_at DATETIME,
  updated_at DATETIME NOT NULL,
  PRIMARY KEY (product, content_id),
  KEY idx_state_level (level, status, updated_at),
  KEY idx_state_space (space_key, level)
)`,
  },
  {
    name: 'v002_findings',
    ddl: `CREATE TABLE IF NOT EXISTS findings (
  id CHAR(16) NOT NULL,
  product VARCHAR(16) NOT NULL,
  content_id VARCHAR(64) NOT NULL,
  content_hash CHAR(64) NOT NULL,
  family VARCHAR(4) NOT NULL,
  rule_id VARCHAR(48) NOT NULL,
  signal_code VARCHAR(16) NOT NULL,
  severity VARCHAR(8) NOT NULL,
  channel VARCHAR(24) NOT NULL,
  matched VARCHAR(600),
  raw_preview VARCHAR(400),
  location VARCHAR(255),
  language VARCHAR(16),
  note VARCHAR(255),
  source VARCHAR(4) NOT NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (id, content_hash),
  KEY idx_findings_content (product, content_id, content_hash),
  KEY idx_findings_time (created_at)
)`,
  },
  {
    name: 'v003_scans',
    ddl: `CREATE TABLE IF NOT EXISTS scans (
  scan_id CHAR(26) NOT NULL,
  product VARCHAR(16) NOT NULL,
  content_id VARCHAR(64) NOT NULL,
  trigger_kind VARCHAR(16) NOT NULL,
  level VARCHAR(12) NOT NULL,
  total_ms INT,
  extract_ms INT,
  detect_ms INT,
  llm_ms INT,
  llm_calls INT,
  llm_cached INT,
  event_at DATETIME,
  scanned_at DATETIME NOT NULL,
  PRIMARY KEY (scan_id),
  KEY idx_scans_time (scanned_at),
  KEY idx_scans_content (product, content_id)
)`,
  },
  {
    name: 'v004_actions',
    ddl: `CREATE TABLE IF NOT EXISTS actions (
  action_key CHAR(64) NOT NULL,
  product VARCHAR(16) NOT NULL,
  content_id VARCHAR(64) NOT NULL,
  action_type VARCHAR(24) NOT NULL,
  outcome VARCHAR(16) NOT NULL,
  detail VARCHAR(512),
  executed_at DATETIME NOT NULL,
  PRIMARY KEY (action_key),
  KEY idx_actions_content (product, content_id),
  KEY idx_actions_time (executed_at)
)`,
  },
  {
    name: 'v005_audit_log',
    ddl: `CREATE TABLE IF NOT EXISTS audit_log (
  seq BIGINT NOT NULL AUTO_INCREMENT,
  at DATETIME NOT NULL,
  actor VARCHAR(128) NOT NULL,
  event VARCHAR(32) NOT NULL,
  product VARCHAR(16),
  content_id VARCHAR(64),
  payload JSON,
  prev_hash CHAR(64) NOT NULL,
  hash CHAR(64) NOT NULL,
  PRIMARY KEY (seq),
  UNIQUE KEY uq_audit_prev (prev_hash),
  KEY idx_audit_time (at)
)`,
  },
  {
    name: 'v006_allowlist',
    ddl: `CREATE TABLE IF NOT EXISTS allowlist (
  product VARCHAR(16) NOT NULL,
  content_id VARCHAR(64) NOT NULL,
  content_hash CHAR(64) NOT NULL,
  engine_version VARCHAR(16) NOT NULL,
  approved_by VARCHAR(128) NOT NULL,
  approved_at DATETIME NOT NULL,
  note VARCHAR(512),
  PRIMARY KEY (product, content_id, content_hash)
)`,
  },
];

export const SCHEMA_VERSION = MIGRATIONS[MIGRATIONS.length - 1]!.name;
const DONE_KEY = 'migrations:done';

/** Run pending migrations. Safe to call often: the KVS flag skips the runner once the schema is current. */
export async function ensureSchema(runner: MigrationPort, kv: Kv, force = false): Promise<string[]> {
  if (!force && (await kv.get<string>(DONE_KEY)) === SCHEMA_VERSION) return [];
  let r = runner;
  for (const m of MIGRATIONS) r = r.enqueue(m.name, m.ddl);
  const applied = await r.run();
  await kv.set(DONE_KEY, SCHEMA_VERSION);
  return applied;
}

// ───── Row types (snake_case as stored) ─────

export type ContentStatus = 'clear' | 'flagged' | 'quarantined' | 'released' | 'confirmed' | 'ready_to_release' | 'allowlisted' | 'unknown';

export interface ContentStateRow {
  product: string;
  content_id: string;
  kind: string;
  parent_id: string | null;
  space_key: string | null;
  title: string | null;
  url: string | null;
  version: number | null;
  level: string;
  status: ContentStatus;
  reasons: string[] | string | null; // JSON column: drivers may return the raw string
  headline: string | null;
  content_hash: string | null;
  visible_hash: string | null;
  hidden_hash: string | null;
  engine_version: string | null;
  author_id: string | null;
  author_trust: string | null;
  restriction_snapshot: unknown;
  notify_comment_id: string | null;
  first_flagged_at: string | null;
  updated_at: string;
}

export interface FindingRow {
  id: string;
  product: string;
  content_id: string;
  content_hash: string;
  family: string;
  rule_id: string;
  signal_code: string;
  severity: string;
  channel: string;
  matched: string | null;
  raw_preview: string | null;
  location: string | null;
  language: string | null;
  note: string | null;
  source: string;
  created_at: string;
}

export interface AuditRow {
  seq: number;
  at: string;
  actor: string;
  event: string;
  product: string | null;
  content_id: string | null;
  payload: unknown;
  prev_hash: string;
  hash: string;
}
