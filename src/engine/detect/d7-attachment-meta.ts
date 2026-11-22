// D7: attachment file checks (§8.4 D7). D7.TYPE_MISMATCH: the magic bytes contradict the file name's extension
// (low, O; the verdict adds R_FILE_TYPE_MISMATCH). Text extraction itself lives in extract/files.

import type { Finding, Segment } from '../../shared/types';
import { newSegment } from '../extract/types';
import { typeMismatch } from '../extract/files/magic';
import { makeFinding, type DocumentDetector } from './rule';

export const D7: DocumentDetector = {
  id: 'D7',
  family: 'D7',
  ruleIds: ['D7.TYPE_MISMATCH'],
  runDocument({ raw, ctx }) {
    if (raw.format !== 'file' || !raw.bytes) return { findings: [] };
    const mm = typeMismatch(raw.filename, raw.bytes);
    if (!mm) return { findings: [] };
    const text = `${raw.filename ?? 'file'}: named .${mm.claimed}, contents are ${mm.actual}`;
    // A file-level finding anchors on a synthetic metadata segment so it has a location and survives storage.
    const seg: Segment = newSegment({ text, channel: 'metadata', path: `attachment ${raw.filename ?? 'file'} > file type`, ordinal: 0 });
    const f: Finding = makeFinding({ ref: ctx.ref, family: 'D7', ruleId: 'D7.TYPE_MISMATCH', signal: 'O', severity: 'low', segment: seg, span: { start: 0, end: text.length }, note: `named .${mm.claimed} but the bytes say ${mm.actual}` });
    return { findings: [f], derived: [seg] };
  },
};
