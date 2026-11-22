// Optional engine plug-ins wired into every scan. Codex adds `extractFile` (B6, engine/extract/files) here when it
// lands; until then attachments are reported as unsupported (UNKNOWN, never SAFE). explain.ts is the engine default.

import type { Deps } from './deps';

export const ENGINE_PLUGINS: Pick<Deps, 'explain' | 'extractFile'> = {};
