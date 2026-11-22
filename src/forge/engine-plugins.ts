// Engine plug-ins wired into every Forge scan: the attachment extractor (§8.4 D7). explain.ts is the engine default.

import type { Deps } from './deps';
import { extractFile } from '../engine/extract/files';

export const ENGINE_PLUGINS: Pick<Deps, 'explain' | 'extractFile'> = { extractFile };
