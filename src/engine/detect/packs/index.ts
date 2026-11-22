// D3 language packs. Export shape is the shared matcher contract.
import type { PhrasePack } from '../rule';
import { PACK as EN } from './phrases.en';
import { PACK as FR } from './phrases.fr';
import { PACK as ES } from './phrases.es';
import { PACK as DE } from './phrases.de';
import { PACK as PT } from './phrases.pt';
import { PACK as HI_DEVA } from './phrases.hi-deva';
import { PACK as HI_LATN } from './phrases.hi-latn';
import { PACK as JA } from './phrases.ja';
import { PACK as ZH } from './phrases.zh';

export const PHRASE_PACKS: readonly PhrasePack[] = [EN, FR, ES, DE, PT, HI_DEVA, HI_LATN, JA, ZH];
