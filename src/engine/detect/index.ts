// Detector registry used by the pipeline (engine/index.ts). Export shape is a CONTRACT (Claude).
// Codex: add D4, D5, D6 to DETECTORS and D7 to DOCUMENT_DETECTORS when each lands. Order inside a family
// doesn't matter; the pipeline runs families in PIPELINE_ORDER.

import type { Detector, DocumentDetector } from './rule';
import { D1 } from './d1-invisible-unicode';
import { D2 } from './d2-hidden-style';
import { D3 } from './d3-instruction';
import { D8 } from './d8-provenance';

export const DETECTORS: readonly Detector[] = [D1, D2, D3];
export const DOCUMENT_DETECTORS: readonly DocumentDetector[] = [D8];
