// Shared engine + API types. CONTRACT (owner: Claude). Codex builds against this file and never edits it;
// ask under "Requests to Claude" in docs/HANDOFF.md instead.
//
// Part 1 is BUILD-PLAN §8.1 verbatim (with the §23.7 add-on fields). Part 2 holds additions the
// pipeline needs that §8.1 does not spell out; each is logged in docs/DECISIONS.md.

// ───────────────────────────── Part 1: §8.1 ─────────────────────────────

export type Level = 'SAFE' | 'SUSPICIOUS' | 'DANGEROUS' | 'UNKNOWN';
export type Mode = 'observe' | 'warn' | 'quarantine';
export type Trust = 'trusted' | 'internal' | 'low' | 'unknown';

export type Channel =
  | 'visible' // normal readable text
  | 'hidden-style' // colour ≈ background, tiny font, display:none, opacity 0
  | 'invisible-unicode' // zero-width / bidi / format chars present inside text
  | 'tag-smuggled' // U+E0020–E007E decoded to ASCII
  | 'vs-smuggled' // variation-selector byte smuggling decoded
  | 'editor-only' // <ac:placeholder>, ADF placeholder: visible only in the editor
  | 'metadata' // image alt/title, link title, macro parameters, file metadata
  | 'encoded' // base64/hex/percent/entity payload decoded
  | 'attachment' // text from an attached file
  | 'image-text'; // text read from inside an image (extra add-on, §23)

export type ContentKind =
  | 'page'
  | 'blogpost'
  | 'footer-comment'
  | 'inline-comment'
  | 'attachment'
  | 'jira-description'
  | 'jira-comment'
  | 'raw-text';

export interface ContentRef {
  product: 'confluence' | 'jira' | 'none';
  kind: ContentKind;
  id: string; // page id, comment id, attachment id, issue key, or "raw"
  parentId?: string; // page id for comments/attachments; issue key for jira comments
  spaceKey?: string; // Confluence space key or Jira project key
  version?: number;
  title?: string;
  url?: string;
}

export interface SegmentContext {
  inCode: boolean;
  inInlineCode: boolean; // <code> in prose or an ADF code mark; code blocks and code macros leave it false
  inQuote: boolean;
  inTable: boolean;
  inExpand: boolean;
  inLink: boolean;
}

export interface SegmentStyle {
  color?: string;
  background?: string;
  fontPx?: number;
  hiddenReason?: string; // HiddenReason when channel is 'hidden-style' (D-016)
  hiddenNote?: string; // short machine note for the finding, e.g. "contrast 1.00 #ffffff on #ffffff" (D-016)
}

export interface Segment {
  id: string; // stable: segmentIdFor(path, ordinal) in src/shared/hash.ts
  text: string; // decoded/plain text of this run
  rawText?: string; // original before decoding (for invisible/encoded runs)
  channel: Channel;
  path: string; // human-ish location, e.g. "body > table[2] > row[3] > cell[1]"
  ordinal: number; // order in document
  context: SegmentContext;
  style?: SegmentStyle;
  /** Addition (DECISIONS D-003): set on segments a detector derived from another segment. */
  derivedFrom?: DerivedFrom;
  /** Addition (DECISIONS D-016): the link target when this run is link text (`context.inLink`). D4 reads it. */
  link?: SegmentLink;
}

/** Addition (D-016). `href` as stored; extractors never resolve or fetch it. */
export interface SegmentLink {
  href: string;
  title?: string;
}

export interface Extracted {
  ref: ContentRef;
  segments: Segment[];
  visibleText: string; // concatenation of visible segments (normalized)
  hiddenText: string; // concatenation of non-visible-channel segments
  truncated: boolean;
  unsupported?: string; // e.g. "attachment type .exe not scanned"
  warnings: string[];
}

export type Signal = 'H' | 'I_RULE' | 'I_LLM' | 'X' | 'O' | 'SMUGGLED' | 'AI_ADDRESSED' | 'STEALTH' | 'P_LOW';

export type Family = 'D1' | 'D2' | 'D3' | 'D4' | 'D5' | 'D6' | 'D7' | 'D8' | 'LLM';
export type Severity = 'info' | 'low' | 'medium' | 'high' | 'critical';

export interface Span {
  start: number;
  end: number;
}

export interface Finding {
  id: string; // findingId(ref.id, ruleId, segment.id, span) in src/shared/hash.ts
  family: Family;
  ruleId: string; // e.g. "D1.TAG_RUN", "D3.EN.OVERRIDE"
  signal: Signal;
  severity: Severity;
  channel: Channel;
  segmentId: string;
  span: Span; // offsets within segment.text
  matched: string; // ≤ 280 chars, the exact span as stored (decoded if hidden)
  raw?: string; // ≤ 120 chars, escaped view of the raw code points e.g. "\u{E0049}\u{E0067}…"
  language?: string; // BCP-47 guess for D3 matches
  note?: string; // short machine note, e.g. "contrast 1.02 vs #FFFFFF"
  source: 'rule' | 'llm';
}

export interface Provenance {
  authorAccountId?: string;
  authorName?: string;
  version?: number;
  trust: Trust;
  stealthEdit: boolean;
}

export interface Reach {
  summary: string;
  anonymous: boolean;
  allLicensedUsers: boolean;
  userCountApprox?: number;
}

export interface Rationale {
  level: Level;
  reasons: ReasonCode[]; // ordered, most important first
  signals: Record<Signal, boolean>;
  keyFindings: string[]; // finding ids that justify the level
  provenance?: Provenance;
  reach?: Reach;
}

export type ReasonCode =
  | 'R_SMUGGLED_TEXT'
  | 'R_HIDDEN_INSTRUCTION'
  | 'R_EXFIL_INSTRUCTION'
  | 'R_OBFUSCATED_INSTRUCTION'
  | 'R_AI_ADDRESSED_VISIBLE'
  | 'R_HIDDEN_TEXT'
  | 'R_EXFIL_SINK'
  | 'R_LLM_FLAG'
  | 'R_STEALTH_EDIT'
  | 'R_LOW_TRUST_AUTHOR'
  | 'R_UNREADABLE'
  | 'R_TRUNCATED'
  | 'R_FILE_TYPE_MISMATCH'
  | 'R_CLEAN'
  | 'R_IMAGE_INSTRUCTION'; // extra add-on, §23.4

export interface Explanation {
  headline: string;
  detail: string[];
}

export interface ScanTimings {
  extractMs: number;
  detectMs: number;
  llmMs: number;
  totalMs: number;
}

export interface ScanLlmUsage {
  used: boolean;
  calls: number;
  cached: number;
  skippedReason?: 'disabled' | 'budget' | 'not-needed';
  /** §23.7 image add-on; absent unless the add-on is built. */
  images?: { read: number; cached: number; skipped: number; skippedReason?: string };
}

export interface ScanResult {
  ref: ContentRef;
  engineVersion: string; // semver; bump when rules change (results store it)
  contentHash: string; // sha256 of raw body
  visibleHash: string; // sha256 of normalized visible text
  hiddenHash: string; // sha256 of normalized hidden text ('' → hash of empty)
  findings: Finding[];
  rationale: Rationale;
  explanation: Explanation; // from explain.ts
  timings: ScanTimings;
  llm: ScanLlmUsage;
}

export interface ScanContext {
  mode: Mode;
  trust: Trust;
  previous?: { visibleHash: string; hiddenHash: string; version?: number };
  siteHosts: string[]; // e.g. ["acme.atlassian.net"]
  allowHosts: string[]; // admin allowlist
  spaceLabelsBenign: string[]; // e.g. ["security-training", "prompt-injection-examples"]
  pageLabels: string[];
  llmEnabled: boolean;
}

export interface LlmPort {
  // implemented by forge/llm-forge.ts and bench/test fakes
  classify(spans: { id: string; text: string }[]): Promise<LlmVerdict[]>;
}

export interface LlmVerdict {
  id: string;
  directedAtAi: 'yes' | 'no' | 'unclear';
  intent: 'override' | 'exfiltrate' | 'action' | 'deceive' | 'none';
  evidence: string;
  votes?: number;
  /** Addition (D-017): the answer came from the cache, not a model call. */
  cached?: boolean;
}

// ───────────────────────────── Part 2: additions ─────────────────────────────

/** Ordering used by the monotonicity invariant I-1 (§8.7 notes). */
export const LEVEL_ORDER: Readonly<Record<Level, number>> = {
  SAFE: 0,
  UNKNOWN: 1,
  SUSPICIOUS: 2,
  DANGEROUS: 3,
};

export const SEVERITY_ORDER: Readonly<Record<Severity, number>> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

export const ALL_SIGNALS: readonly Signal[] = ['H', 'I_RULE', 'I_LLM', 'X', 'O', 'SMUGGLED', 'AI_ADDRESSED', 'STEALTH', 'P_LOW'];

/** Link from a derived segment (decoded tags, VS bytes, ZW binary, base64 …) back to its source. */
export interface DerivedFrom {
  segmentId: string; // the segment the payload was found in
  ruleId: string; // the rule that decoded it, e.g. "D1.TAG_RUN", "D5.BASE64"
  depth: number; // 1 for a first decode, 2 for a decode of a decode (§8.4 D5 caps at 2)
  span: Span; // where the encoded form sits in the source segment's text
}

/** Input to `scan()` (§8.2). The Forge adapters and the bench both build one of these. */
export type RawFormat = 'storage' | 'adf' | 'text' | 'file';

export type ReadError = 'not-found' | 'forbidden' | 'too-large' | 'unsupported' | 'rate-limited' | 'error';

export interface RawContent {
  ref: ContentRef;
  format: RawFormat;
  body?: string; // storage XHTML (format 'storage') or plain text (format 'text')
  adf?: unknown; // parsed ADF document (format 'adf')
  bytes?: Uint8Array; // file content (format 'file')
  filename?: string; // file name as uploaded; the extension is a claim, the magic bytes decide (§8.4 D7)
  mediaType?: string; // media type as reported by the product
  declaredSize?: number; // size the product reports, checked before download
  readError?: ReadError; // set when the content could not be fetched; the verdict is then UNKNOWN (I-11)
  readErrorDetail?: string;
}

/** §8.8 policy output. policy.ts (Claude) produces it; policy-exec.ts executes it idempotently (§9.4). */
export type ActionType =
  | 'record'
  | 'label'
  | 'unlabel'
  | 'restrict'
  | 'comment'
  | 'badge'
  | 'mark-ready-to-release'
  | 'issue-property'
  | 'jira-comment-visibility';

export type Badge = 'green' | 'amber' | 'red' | 'grey';

export interface PlannedAction {
  type: ActionType;
  label?: string; // for 'label' / 'unlabel'
  badge?: Badge; // for 'badge'
}

export interface ActionPlan {
  level: Level;
  mode: Mode;
  trust: Trust;
  badge: Badge;
  actions: PlannedAction[]; // in execution order
}

/** Contract for explain.ts (Codex, §8.10): written last, from the rationale and key findings only. */
export interface ExplainInput {
  rationale: Rationale;
  findings: Finding[]; // all findings; explain uses rationale.keyFindings to pick
  plan?: ActionPlan; // when present, explain adds the action line
  ref: ContentRef;
}

export type Explainer = (input: ExplainInput) => Explanation;

/**
 * Why the extractor put a run on the `hidden-style` channel (D-016). D2 maps each to a rule:
 * low-contrast → D2.LOW_CONTRAST, tiny-font → D2.TINY_FONT, display-none / transparent / hidden-excerpt →
 * D2.DISPLAY_NONE, html-comment → D2.HTML_COMMENT, dark-mode → D2.DARK_MODE.
 */
export type HiddenReason = 'low-contrast' | 'tiny-font' | 'display-none' | 'transparent' | 'hidden-excerpt' | 'html-comment' | 'dark-mode';
