// Byline dynamic properties (§11.1, VERIFY-LOG V-100): the title shows the verdict without opening the popup.
// Returns { title, tooltip }; any failure falls back to the static title.

import { PRODUCT_NAME } from '../../shared/brand';
import type { Level } from '../../shared/types';
import type { Deps } from '../deps';
import { getState } from '../store/content-state';

const TITLE: Readonly<Record<Level, string>> = { SAFE: 'Safe', SUSPICIOUS: 'Suspicious', DANGEROUS: 'Hidden instruction', UNKNOWN: "Couldn't check" };

export async function bylineDynamic(deps: Deps, payload: unknown, _context: unknown): Promise<{ title: string; tooltip: string }> {
  try {
    const id = (payload as { extension?: { content?: { id?: string | number } } })?.extension?.content?.id;
    if (id === undefined) {
      console.warn(`byline: no content id in payload (keys: ${Object.keys((payload as object) ?? {}).join(',')})`);
      return { title: PRODUCT_NAME, tooltip: 'Checks this page for hidden instructions aimed at AI' };
    }
    const s = await getState(deps.db, 'confluence', String(id));
    if (!s) return { title: `${PRODUCT_NAME}: Not scanned yet`, tooltip: 'Scanning… usually within half a minute of an edit' };
    const title = s.status === 'allowlisted' ? 'Reviewed safe' : TITLE[s.level];
    return { title: `${PRODUCT_NAME}: ${title}`, tooltip: s.headline ?? title };
  } catch (e) {
    console.warn(`byline: verdict lookup failed: ${(e as Error)?.name ?? 'Error'} ${(e as Error)?.message?.slice(0, 120) ?? ''}`);
    return { title: PRODUCT_NAME, tooltip: 'Checks this page for hidden instructions aimed at AI' };
  }
}
