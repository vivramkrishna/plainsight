// Detector registry used by the pipeline (engine/index.ts). Export shape is a CONTRACT (Claude).
// Codex: add D7 to DOCUMENT_DETECTORS when it lands (B6). Order inside a family
// doesn't matter; the pipeline runs families in PIPELINE_ORDER.

import type { Detector, DocumentDetector } from './rule';
import { D1 } from './d1-invisible-unicode';
import { D2 } from './d2-hidden-style';
import { D2_COLLAPSED } from './d2-collapsed';
import { D3 } from './d3-instruction';
import { D4 } from './d4-exfil';
import { D5 } from './d5-encoded';
import { D6 } from './d6-homoglyph';
import { D7 } from './d7-attachment-meta';
import { D8 } from './d8-provenance';

export const DETECTORS: readonly Detector[] = [D1, D2, D5, D3, D4, D6];
export const DOCUMENT_DETECTORS: readonly DocumentDetector[] = [D2_COLLAPSED, D7, D8];
