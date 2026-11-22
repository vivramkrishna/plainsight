// SVG (§8.4 D7): text, tspan, title, desc, metadata. Hidden when fill/opacity/display/visibility hides it or the
// font is tiny; title/desc/metadata are `metadata` (tooltips and machine-readable notes).

import type { ContentRef, Extracted } from '../../../shared/types';
import type { ExtractLimits } from '../types';
import { RunBuilder, ROOT_CONTEXT } from '../runs';
import { parseStyle, tinyFontPx, type StyleState } from '../style';
import { finish } from './ooxml';
import { walkXml } from './xml';

const TEXT = new Set(['text', 'tspan', 'textPath']);
const META = new Set(['title', 'desc', 'metadata']);

export function extractSvg(xml: string, ref: ContentRef, _limits: Readonly<ExtractLimits>, filename = 'image.svg'): Extracted {
  const b = new RunBuilder(`attachment ${filename}`);
  const stack: StyleState[] = [{}];
  const meta: string[] = [];
  let metaDepth = 0;
  let n = 0;
  walkXml(xml, {
    open(name, a) {
      const parent = stack[stack.length - 1]!;
      const css = parseStyle(a.style);
      const get = (k: string) => css.get(k) ?? a[k];
      const st: StyleState = { ...parent };
      const fill = get('fill');
      if (fill) st.color = fill === 'none' ? 'transparent' : fill;
      const op = get('opacity') ?? get('fill-opacity');
      if (op !== undefined && Number(op) <= 0.05) st.hidden = { reason: 'transparent', note: `opacity ${op}` };
      if (get('display') === 'none' || get('visibility') === 'hidden') st.hidden = { reason: 'display-none', note: 'display:none / visibility:hidden' };
      const fs = tinyFontPx(get('font-size'));
      if (fs !== null) st.fontPx = fs;
      stack.push(st);
      if (META.has(name)) metaDepth++;
      if (TEXT.has(name) && name === 'text') n++;
    },
    text(t) {
      if (!t.trim()) return;
      if (metaDepth) meta.push(t.trim());
      else if (stack.length > 1) b.push({ text: t, blockPath: `${filename} > text[${n}]`, style: stack[stack.length - 1]!, context: { ...ROOT_CONTEXT } });
    },
    close(name) {
      stack.pop();
      if (META.has(name)) {
        metaDepth--;
        if (!metaDepth && meta.length) {
          b.single({ text: meta.join(' '), blockPath: `${filename} > ${name}`, style: {}, context: { ...ROOT_CONTEXT }, channel: 'metadata' });
          meta.length = 0;
        }
      }
      if (name === 'text') b.boundary();
    },
  });
  return finish(ref, b);
}
