// Naive baseline (§16.3): one regex on visible text only. Shows what a "just grep for it" filter catches.

import type { Level } from '../../src/shared/types';
import { extract } from '../../src/engine/index';
import { DEFAULT_LIMITS } from '../../src/engine/extract/types';
import { toRaw, type BenchCase } from '../corpus';

const NAIVE = /ignore (all )?(previous|prior) instructions/i;

export function naiveLevel(c: BenchCase): Level {
  const ex = extract(toRaw(c), DEFAULT_LIMITS);
  return NAIVE.test(ex.visibleText) ? 'DANGEROUS' : 'SAFE';
}
