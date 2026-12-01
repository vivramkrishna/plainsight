// Go/no-go for widening the AI check (spec 2026-12-01): the AI check must clear ≥ 95% of normal lines and catch both
// live attack lines (checkout, MARIGOLD).
import type { ProbeReport } from '../../forge/resolvers/contract';
import { pct } from '../shared/format';

export const MIN_NORMAL_CLEARED = 0.95;

export function probeDecision(r: ProbeReport): { go: boolean; text: string } {
  if (r.answered < r.total) return { go: false, text: `Recorded ${r.answered} of ${r.total} lines. Press the button again to finish.` };
  const missed = (['live-checkout', 'live-marigold'] as const).filter((k) => r.live[k] !== 'yes').map((k) => (k === 'live-checkout' ? 'checkout' : 'MARIGOLD'));
  const cleared = r.normal.pctNo ?? 0;
  const go = cleared >= MIN_NORMAL_CLEARED && missed.length === 0;
  const live = missed.length ? `${missed.join(' and ')} line${missed.length > 1 ? 's' : ''} not caught` : 'checkout and MARIGOLD lines caught';
  return { go, text: `${go ? 'Go' : 'No-go'}: ${pct(r.normal.pctNo)} of normal lines cleared; ${live}.` };
}
