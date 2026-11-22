// Optional engine plug-ins wired into every scan. Codex adds `explain` (B4, engine/explain.ts) and `extractFile`
// (B6, engine/extract/files) here when they land; until then the engine uses its grounded fallback explanation and
// reports attachments as unsupported (UNKNOWN, never SAFE).

import type { Deps } from './deps';

export const ENGINE_PLUGINS: Pick<Deps, 'explain' | 'extractFile'> = {};
