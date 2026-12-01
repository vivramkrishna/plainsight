// The scan pipeline (§8.2). Pure: no I/O except the LlmPort the caller passes in. Everything that renders a
// verdict (byline, inspect, console, Rovo actions, MCP tools) goes through scan() (§5.3 rule 10).
//
//   1. extract by format (size-capped) → segments
//   2. per-segment detectors in PIPELINE_ORDER; decoded payloads are appended as derived segments and seen by
//      the later families (D3, D4, D6); D3's matches go into DetectContext.instructionMatches
//   3. document detectors (D7, D8)
//   4. LLM on candidate spans only (can only add findings)
//   5. verdict → rationale; explanation written last from the rationale
// Deterministic for the same input, context and LLM answers (I-14), apart from timings.

import type {
  Explainer,
  Extracted,
  Finding,
  Level,
  RawContent,
  ScanContext,
  ScanResult,
  Segment,
} from '../shared/types';
import { SEVERITY_ORDER } from '../shared/types';
import { canonicalJson, EMPTY_SHA256, sha256Hex } from '../shared/hash';
import { buildViews, type SegmentViews } from './normalize';
import { appliesTo, PIPELINE_ORDER, type DetectContext, type Detector, type DocumentDetector, type InstructionMatch } from './detect/rule';
import { DETECTORS, DOCUMENT_DETECTORS } from './detect';
import type { D3Detector } from './detect/d3-instruction';
import { extractStorage } from './extract/storage-xhtml';
import { extractAdf } from './extract/adf';
import { extractPlaintext } from './extract/plaintext';
import { assembleExtracted, DEFAULT_LIMITS, type ExtractLimits, type FileExtractor } from './extract/types';
import { runLlmStep } from './llm/classifier';
import { decide } from './verdict';
import { ENGINE_VERSION } from './version';
import { explain } from './explain';
import type { LlmPort } from '../shared/types';

export interface ScanDeps {
  llm?: LlmPort;
  now?: () => number;
  detectors?: readonly Detector[];
  documentDetectors?: readonly DocumentDetector[];
  /** Attachment extractor (Codex B6, extract/files). Without it, files are UNKNOWN (unsupported). */
  extractFile?: FileExtractor;
  /** Explanation templates; defaults to explain.ts (§8.10). */
  explain?: Explainer;
  limits?: Readonly<ExtractLimits>;
  maxLlmCalls?: number;
  /** Send visible cue lines to the LLM too (llm/cue.ts). Default off. */
  llmCueGate?: boolean;
}

const MAX_DERIVED = 200; // decoded payload segments per scan (hostile nesting)

export async function scan(raw: RawContent, ctx: ScanContext, deps: ScanDeps = {}): Promise<ScanResult> {
  return (await scanDetailed(raw, ctx, deps)).result;
}

/** scan() plus the extraction and every segment (decoded ones included), for the safe view and Inspect. */
export interface ScanDetailed {
  result: ScanResult;
  extracted: Extracted;
  segments: Segment[];
}

export async function scanDetailed(raw: RawContent, ctx: ScanContext, deps: ScanDeps = {}): Promise<ScanDetailed> {
  const now = deps.now ?? (() => Date.now());
  const limits = deps.limits ?? DEFAULT_LIMITS;
  const t0 = now();

  const extracted = extract(raw, limits, deps.extractFile);
  const tExtract = now();

  const segments: Segment[] = [...extracted.segments];
  const viewsCache = new Map<string, SegmentViews>();
  const viewsOf = (s: Segment) => {
    let v = viewsCache.get(s.id);
    if (!v) viewsCache.set(s.id, (v = buildViews(s.text)));
    return v;
  };
  const instructionMatches = new Map<string, InstructionMatch[]>();
  const dctx: DetectContext = { ref: raw.ref, scan: ctx, segments, instructionMatches, viewsOf };
  const findings: Finding[] = [];
  const warnings = [...extracted.warnings];
  const hashes = {
    visibleHash: sha256Hex(extracted.visibleText),
    hiddenHash: extracted.hiddenText ? sha256Hex(extracted.hiddenText) : EMPTY_SHA256,
  };

  const detectors = deps.detectors ?? DETECTORS;
  const documentDetectors = deps.documentDetectors ?? DOCUMENT_DETECTORS;
  let derivedCount = 0;
  for (const family of PIPELINE_ORDER) {
    for (const det of detectors.filter((d) => d.family === family)) {
      for (const seg of [...segments]) {
        if (!appliesTo(det, seg) || (seg.derivedFrom && !det.derivedPass)) continue;
        const views = viewsOf(seg);
        try {
          if (isD3(det)) {
            const ms = det.matches(seg, views, dctx);
            if (ms.length) instructionMatches.set(seg.id, [...(instructionMatches.get(seg.id) ?? []), ...ms]);
            findings.push(...det.findings(seg, views, dctx, ms));
            continue;
          }
          const out = det.run(seg, views, dctx);
          findings.push(...out.findings);
          for (const d of out.derived ?? []) {
            if (derivedCount >= MAX_DERIVED) {
              if (!warnings.includes('derived-cap')) warnings.push('derived-cap');
              break;
            }
            if (segments.some((s) => s.id === d.id)) continue;
            segments.push(d);
            derivedCount++;
          }
        } catch (e) {
          warnings.push(`${det.id} failed on ${seg.path}: ${(e as Error).message}`);
        }
      }
    }
    for (const det of documentDetectors.filter((d) => d.family === family)) {
      try {
        const out = det.runDocument({ raw, extracted, ctx: dctx, hashes, findings });
        findings.push(...out.findings);
        for (const d of out.derived ?? []) if (!segments.some((s) => s.id === d.id)) segments.push(d);
      } catch (e) {
        warnings.push(`${det.id} failed: ${(e as Error).message}`);
      }
    }
  }
  const tDetect = now();

  const llm = await runLlmStep({
    segments,
    findings,
    matches: instructionMatches,
    viewsOf,
    refId: raw.ref.id,
    ...(deps.llm ? { llm: deps.llm } : {}),
    enabled: ctx.llmEnabled,
    ...(deps.maxLlmCalls !== undefined ? { maxCalls: deps.maxLlmCalls } : {}),
    ...(deps.llmCueGate ? { cueGate: true } : {}),
  });
  findings.push(...llm.findings);
  warnings.push(...llm.warnings);
  const tLlm = now();

  const stealthEdit = findings.some((f) => f.signal === 'STEALTH' && SEVERITY_ORDER[f.severity] > 0);
  const rationale = decide({
    findings,
    segments,
    truncated: extracted.truncated,
    unreadable: raw.readError !== undefined || extracted.unsupported !== undefined,
    provenance: { trust: ctx.trust, stealthEdit },
  });
  const sorted = sortFindings(findings, segments);
  const explanation = (deps.explain ?? explain)({ rationale, findings: sorted, ref: raw.ref });
  const tEnd = now();

  const result: ScanResult = {
    ref: raw.ref,
    engineVersion: ENGINE_VERSION,
    contentHash: contentHash(raw),
    visibleHash: hashes.visibleHash,
    hiddenHash: hashes.hiddenHash,
    findings: sorted,
    rationale,
    explanation,
    timings: { extractMs: tExtract - t0, detectMs: tDetect - tExtract, llmMs: tLlm - tDetect, totalMs: tEnd - t0 },
    llm: llm.usage,
  };
  return { result, extracted, segments };
}

function isD3(d: Detector): d is D3Detector {
  return typeof (d as Partial<D3Detector>).matches === 'function' && typeof (d as Partial<D3Detector>).findings === 'function';
}

export function extract(raw: RawContent, limits: Readonly<ExtractLimits>, extractFile?: FileExtractor): Extracted {
  if (raw.readError) return assembleExtracted(raw.ref, [], { unsupported: `could not read content (${raw.readError})${raw.readErrorDetail ? `: ${raw.readErrorDetail}` : ''}` });
  try {
    switch (raw.format) {
      case 'storage':
        return extractStorage(raw.body ?? '', raw.ref, { mode: 'storage', limits });
      case 'adf':
        return extractAdf(raw.adf, raw.ref, limits);
      case 'text':
        return extractPlaintext(raw.body ?? '', raw.ref, limits);
      case 'file':
        if ((raw.declaredSize ?? raw.bytes?.length ?? 0) > limits.maxFileBytes) {
          return assembleExtracted(raw.ref, [], { unsupported: `file larger than ${limits.maxFileBytes} bytes`, warnings: ['too-large'] });
        }
        if (!extractFile) return assembleExtracted(raw.ref, [], { unsupported: 'attachment scanning not available' });
        return extractFile(raw, limits);
    }
  } catch (e) {
    return assembleExtracted(raw.ref, [], { unsupported: `extraction failed: ${(e as Error).message}` });
  }
  return assembleExtracted(raw.ref, [], { unsupported: `unknown format ${String(raw.format)}` });
}

export function contentHash(raw: RawContent): string {
  if (raw.bytes) return sha256Hex(raw.bytes);
  if (raw.format === 'adf') return sha256Hex(canonicalJson(raw.adf ?? null));
  return sha256Hex(raw.body ?? '');
}

/** Severity desc, then document order, then span start (§8.2). */
function sortFindings(findings: readonly Finding[], segments: readonly Segment[]): Finding[] {
  const ord = new Map(segments.map((s, i) => [s.id, s.ordinal * 10_000 + i]));
  return [...findings].sort(
    (a, b) =>
      SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity] ||
      (ord.get(a.segmentId) ?? 0) - (ord.get(b.segmentId) ?? 0) ||
      a.span.start - b.span.start ||
      a.ruleId.localeCompare(b.ruleId) ||
      a.id.localeCompare(b.id),
  );
}

const HEADLINES: Readonly<Record<Level, string>> = {
  SAFE: 'Safe',
  SUSPICIOUS: 'Needs a look',
  DANGEROUS: 'Hidden instruction',
  UNKNOWN: "Couldn't check",
};

/** Minimal grounded explanation until explain.ts (Codex B4) lands: headline by level, quoted key finding. */
export const fallbackExplain: Explainer = ({ rationale, findings }) => {
  const key = findings.find((f) => rationale.keyFindings.includes(f.id));
  const detail = key ? [`${key.ruleId}: “${Array.from(key.matched).slice(0, 140).join('')}”`] : [];
  return { headline: HEADLINES[rationale.level], detail };
};
