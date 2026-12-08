// Resolver names + request/response types for every UI screen. CONTRACT.
// The UI (src/frontend/**) calls only these, with `invoke<Res<'name'>>('name', payload)` from @forge/bridge.
// Write resolvers (release, confirm, markSafe, bulkRelease, saveSettings, setSpaceMode, startBackfill, seed*)
// are authorized server-side from the module context (§8.9); the UI only hides buttons using `canReview`.

import type { Level, Mode, ReasonCode, Trust, Channel } from '../../shared/types';
import type { ContentStatus } from '../store/migrations';

export type Product = 'confluence' | 'jira';

export interface ItemKey {
  product: Product;
  contentId: string;
}

export interface FindingRowView {
  id: string;
  ruleId: string;
  family: string;
  signal: string;
  severity: string;
  channel: Channel | string;
  where: string;
  /** What humans see at that spot; usually '' (nothing). */
  visibleToHumans: string;
  /** What AI reads (decoded when hidden). */
  aiReads: string;
  /** The matched sub-span split for highlighting: prefix + highlight + suffix === aiReads (clipped). */
  highlight: { prefix: string; match: string; suffix: string };
  /** Escaped code points (`\u{E0041}…`) for smuggled text; undefined when not useful. */
  raw?: string;
  note?: string;
  language?: string;
  source: 'rule' | 'llm' | string;
}

export interface ProvenanceView {
  authorAccountId?: string;
  authorLabel?: string;
  version?: number;
  stealthEdit: boolean;
  trust: Trust;
  seededByDemo: boolean;
}

export interface ReachView {
  summary: string;
  anonymous: boolean;
  allLicensedUsers: boolean;
  userCountApprox?: number;
}

export interface VerdictView {
  item: ItemKey & { kind: string; title?: string; url?: string; spaceKey?: string; version?: number };
  scanned: boolean;
  level: Level;
  status: ContentStatus | 'not_scanned';
  headline: string;
  detail: string[];
  reasons: ReasonCode[] | string[];
  scannedAt?: string;
  allowlisted?: { by: string; at: string };
  /** The viewer may Release / Confirm / Mark safe this item (server re-checks on every write). */
  canReview: boolean;
}

export interface InspectView extends VerdictView {
  rows: FindingRowView[];
  provenance?: ProvenanceView;
  reach?: ReachView;
  /** Actions Plainsight took (label, restrict, comment …) with outcomes; restrict failures explain why. */
  actions: { type: string; outcome: string; detail?: string; at: string }[];
}

export interface QueueRow extends ItemKey {
  kind: string;
  level: Level;
  status: ContentStatus;
  title?: string;
  url?: string;
  spaceKey?: string;
  headline?: string;
  authorAccountId?: string;
  authorTrust?: Trust;
  firstFlaggedAt?: string;
  updatedAt: string;
}

export interface OverviewView {
  checklist: { demoLoaded: boolean; modeChosen: boolean; anyScans: boolean };
  stats: { scanned7d: number; flagged: number; quarantined: number; medianScanMs: number | null; p95ScanMs: number | null; llmCallsToday: number; llmDailyCap: number; llmEnabled: boolean };
  recent: QueueRow[];
  defaultMode: Mode;
  latestBackfill?: BackfillView;
  /** Data for the Overview "Try Plainsight in 3 minutes" guide. */
  guide: {
    demoSpaceKey?: string;
    /** The demo page the guide sends judges to; only while Plainsight still holds its row (not removed). */
    keyPage?: { title: string; url: string };
    /** The last live check, counted from its own rows. */
    liveCheck?: { ranAt: string; passed: number; total: number };
  };
  /** Demo seeding progress while "Load demo space" runs (it is a queued job). */
  seed?: { status: 'queued' | 'running' | 'done' | 'failed'; created: number; total: number; error?: string };
}

export interface SpaceRow {
  spaceKey: string;
  name?: string;
  mode: Mode;
  modeIsDefault: boolean;
  scanned: number;
  flagged: number;
}

export interface BackfillView {
  runId: string;
  spaces: string[];
  /** Jira projects in the same run ("Scan existing content"). */
  projects: string[];
  queued: number;
  done: number;
  status: 'running' | 'done' | 'failed';
  startedAt: string;
  error?: string;
}

export interface AuditRowView {
  seq: number;
  at: string;
  actor: string;
  event: string;
  product?: string;
  contentId?: string;
  payload: unknown;
}

export interface SettingsView {
  defaultMode: Mode;
  modes: Record<string, Mode>;
  reviewers: string[];
  llmEnabled: boolean;
  llmDailyCap: number;
  allowHosts: string[];
  benignLabels: string[];
  retentionDays: number;
  jiraProjects: string[];
}

export interface LiveCheckRow {
  title: string;
  contentId?: string;
  expected: Level;
  actual: Level | 'not_scanned';
  pass: boolean;
  ms?: number;
}

export interface BenchmarkView {
  /** Numbers from docs/BENCHMARK.md bundled at build time (src/shared/benchmark-shipped.ts); null when none is bundled. */
  shipped: { generatedAt: string; rows: { metric: string; value: string; n: string }[] } | null;
  live?: { ranAt: string; rows: LiveCheckRow[]; precision: number | null; recall: number | null; medianMs: number | null };
}

/** AI-check probe (console Benchmark tab, spec 2026-12-01). */
export interface ProbeProgress {
  total: number;
  next: number;
  finished: boolean;
}

export interface ProbeReport {
  total: number;
  answered: number;
  normal: { yes: number; unclear: number; no: number; pctNo: number | null };
  attack: { yes: number; total: number };
  live: Record<'live-checkout' | 'live-marigold', 'yes' | 'no' | 'unclear' | 'missing'>;
  /** "source: text" for normal lines the AI check did not clear. */
  flaggedNormal: string[];
  /** { [cacheKey]: LlmVerdict } in the bench/llm-cache format. */
  cacheJson: string;
}

export interface IssueContextView {
  issueKey: string;
  items: VerdictView[];
  canReview: boolean;
}

export interface StripView {
  version: number;
  removed: { kind: string; text: string; chars: number }[];
  left: { kind: string; text: string; reason: string }[];
}

export type Ok = { ok: true };
export type Fail = { ok: false; error: string; status?: number };

/** name → [payload, result]. Every result may also be a Fail (`{ ok: false, error }`). */
export interface ResolverDefs {
  // Read-only (any viewer; data filtered to what the module context allows)
  getVerdict: [{ product?: Product; contentId?: string }, VerdictView];
  getInspect: [{ product?: Product; contentId?: string }, InspectView];
  rescan: [{ product?: Product; contentId?: string }, { queued: true }];
  getOverview: [Record<string, never>, OverviewView];
  listQueue: [{ levels?: Level[]; statuses?: ContentStatus[]; spaceKey?: string; offset?: number; limit?: number }, { rows: QueueRow[]; offset: number; more: boolean }];
  listSpaces: [Record<string, never>, { rows: SpaceRow[] }];
  getSpaceView: [Record<string, never>, { spaceKey: string; mode: Mode; modeIsDefault: boolean; rows: QueueRow[]; canReview: boolean }];
  getAudit: [{ beforeSeq?: number }, { rows: AuditRowView[]; more: boolean }];
  verifyAudit: [Record<string, never>, { ok: boolean; entries: number; brokenAt?: number }];
  getSettings: [Record<string, never>, SettingsView];
  getBackfill: [{ runId?: string }, BackfillView | null];
  getBenchmark: [Record<string, never>, BenchmarkView];
  getIssueContext: [{ issueKey?: string }, IssueContextView];
  getProbeReport: [Record<string, never>, ProbeReport];
  // Writes (authorized server-side, audited)
  release: [ItemKey, Ok & { status: ContentStatus }];
  confirm: [ItemKey, Ok & { status: ContentStatus }];
  markSafe: [ItemKey & { note?: string }, Ok & { status: ContentStatus }];
  /** Owner, reviewer or admin: new page version without the hidden content (P2-4). Written as the user. */
  stripHidden: [ItemKey, Ok & StripView];
  bulkRelease: [{ items: ItemKey[] }, Ok & { released: number; failed: { item: ItemKey; error: string }[] }];
  saveSettings: [Partial<SettingsView>, Ok & { settings: SettingsView }];
  setSpaceMode: [{ spaceKey: string; mode: Mode | 'default' }, Ok];
  startBackfill: [{ spaceKeys?: string[] }, Ok & { progress: BackfillView }];
  // Demo data: seed and remove the demo space and work items; run the shipped live check.
  seedDemo: [{ jiraProjectKey?: string }, Ok & { spaceKey: string; pages: number }];
  removeDemo: [Record<string, never>, Ok & { removed: number }];
  runLiveCheck: [Record<string, never>, NonNullable<BenchmarkView['live']>];
  /** Console admin: run the next batch of probe lines through the AI check (spends LLM budget). */
  recordProbe: [{ offset?: number }, Ok & ProbeProgress];
}

export type ResolverName = keyof ResolverDefs;
export type Req<N extends ResolverName> = ResolverDefs[N][0];
export type Res<N extends ResolverName> = ResolverDefs[N][1] | Fail;

/** Module keys from manifest.yml; the resolver context's moduleKey decides the viewer's powers (§8.9). */
export const MODULE_KEYS = {
  byline: 'plainsight-byline',
  inspect: 'plainsight-inspect',
  console: 'plainsight-console',
  spaceSettings: 'plainsight-space-settings',
  issueContext: 'plainsight-issue-context',
} as const;
