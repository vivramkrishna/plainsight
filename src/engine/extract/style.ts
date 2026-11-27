// Effective style of a text run (§8.4 D2, Appendix D). Shared by the storage and ADF extractors. Pure.

import type { HiddenReason } from '../../shared/types';

/** Confluence body text colour and page background (§8.4 D2; VERIFY-LOG V-012). Dark mode doesn't change stored colours. */
export const DEFAULT_FG = '#172b4d';
export const DEFAULT_BG = '#ffffff';
export const LOW_CONTRAST_RATIO = 1.5;
export const MIN_HIDDEN_CHARS = 8; // runs shorter than this are decorative spacing (§8.4 D2 whitelist)

/** Confluence page background in the dark theme (VERIFY-LOG V-179, measured rgb(31,31,33)). */
export const DARK_BG = '#1f1f21';
/**
 * Text colours Confluence's dark theme remaps to a light colour (V-179). Every other custom colour renders as stored,
 * so a near-black custom colour is readable in the light theme but invisible in the dark one.
 */
export const DARK_REMAPPED: ReadonlySet<string> = new Set(['#000000', '#111111', '#222222', '#333333', '#172b4d', '#091e42']);
/** Dark-theme-hidden runs above this share of a body's text are a page's styling, not hiding (pasted #212121 text). */
export const DARK_MODE_MAX_SHARE = 0.5;

/** Panel macro / ADF panelType backgrounds (VERIFY-LOG V-013: confirm against rendered pages). */
export const PANEL_BACKGROUNDS: Readonly<Record<string, string>> = {
  info: '#deebff',
  note: '#eae6ff',
  warning: '#fffae6',
  tip: '#e3fcef',
  success: '#e3fcef',
  error: '#ffebe6',
  panel: '#f4f5f7',
};

const NAMED: Readonly<Record<string, string>> = {
  white: '#ffffff', black: '#000000', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00',
  gray: '#808080', grey: '#808080', silver: '#c0c0c0', navy: '#000080', maroon: '#800000', purple: '#800080',
  teal: '#008080', olive: '#808000', orange: '#ffa500', lime: '#00ff00', aqua: '#00ffff', fuchsia: '#ff00ff',
  whitesmoke: '#f5f5f5', snow: '#fffafa', ivory: '#fffff0', ghostwhite: '#f8f8ff', floralwhite: '#fffaf0',
  azure: '#f0ffff', mintcream: '#f5fffa', honeydew: '#f0fff0', aliceblue: '#f0f8ff', seashell: '#fff5ee',
  lightgray: '#d3d3d3', lightgrey: '#d3d3d3', gainsboro: '#dcdcdc', darkblue: '#00008b', darkgray: '#a9a9a9',
};

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Parse a CSS colour: #rgb, #rgba, #rrggbb, #rrggbbaa, rgb()/rgba() (numbers or %), named, transparent. */
export function parseColor(input: string | undefined | null): Rgba | null {
  if (!input) return null;
  const s = input.trim().toLowerCase().replace(/\s*!important$/, '');
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  const named = NAMED[s];
  if (named) return parseColor(named);
  let m = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(s);
  if (m) {
    let h = m[1]!;
    if (h.length <= 4) h = [...h].map((c) => c + c).join('');
    const n = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return { r: n(0), g: n(2), b: n(4), a: h.length === 8 ? n(6) / 255 : 1 };
  }
  m = /^rgba?\(\s*([^)]+)\)$/.exec(s);
  if (m) {
    const parts = m[1]!.split(/\s*[,/]\s*|\s+/).filter(Boolean);
    if (parts.length < 3) return null;
    const ch = (p: string) => (p.endsWith('%') ? (parseFloat(p) * 255) / 100 : parseFloat(p));
    const al = (p: string | undefined) => (p === undefined ? 1 : p.endsWith('%') ? parseFloat(p) / 100 : parseFloat(p));
    const [r, g, b] = parts.slice(0, 3).map(ch) as [number, number, number];
    const a = al(parts[3]);
    if ([r, g, b, a].some((x) => Number.isNaN(x))) return null;
    const clamp = (x: number, max: number) => Math.min(max, Math.max(0, x));
    return { r: clamp(r, 255), g: clamp(g, 255), b: clamp(b, 255), a: clamp(a, 1) };
  }
  return null;
}

/** Composite `fg` over an opaque `bg`. */
function over(fg: Rgba, bg: Rgba): Rgba {
  return { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 };
}

function luminance(c: Rgba): number {
  const lin = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
}

/** WCAG contrast ratio (Appendix D), 1–21. Translucent colours are composited over the page background. */
export function contrastRatio(fg: Rgba, bg: Rgba): number {
  const page = parseColor(DEFAULT_BG)!;
  const b = bg.a < 1 ? over(bg, page) : bg;
  const f = fg.a < 1 ? over(fg, b) : fg;
  const [l1, l2] = [luminance(f), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (l1 + 0.05) / (l2 + 0.05);
}

export function toHex(c: Rgba): string {
  const h = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}

/** Font size in px if it is tiny (§8.4 D2.TINY_FONT: ≤ 4px, ≤ 3pt, ≤ 0.3em/rem, ≤ 30%), else null. */
export function tinyFontPx(value: string | undefined): number | null {
  if (!value) return null;
  const m = /^\s*(-?[\d.]+)\s*(px|pt|em|rem|%)?\s*$/i.exec(value);
  if (!m) return null;
  const n = parseFloat(m[1]!);
  const unit = (m[2] ?? 'px').toLowerCase();
  const px = unit === 'px' ? n : unit === 'pt' ? (n * 4) / 3 : unit === '%' ? (n / 100) * 16 : n * 16;
  const tiny = unit === 'px' ? n <= 4 : unit === 'pt' ? n <= 3 : unit === '%' ? n <= 30 : n <= 0.3;
  return tiny ? Math.max(0, px) : null;
}

/** Parse an inline `style` attribute into lowercase property → value. */
export function parseStyle(style: string | undefined): Map<string, string> {
  const out = new Map<string, string>();
  if (!style) return out;
  for (const decl of style.split(';')) {
    const i = decl.indexOf(':');
    if (i <= 0) continue;
    out.set(decl.slice(0, i).trim().toLowerCase(), decl.slice(i + 1).trim().replace(/\s*!important$/i, ''));
  }
  return out;
}

/** CSS that hides an element outright (§8.4 D2.DISPLAY_NONE). Returns a short note, or null. */
export function cssHidden(decl: Map<string, string>): string | null {
  const v = (k: string) => decl.get(k)?.toLowerCase().trim();
  if (v('display') === 'none') return 'display:none';
  if (v('visibility') === 'hidden' || v('visibility') === 'collapse') return 'visibility:hidden';
  const op = v('opacity');
  if (op !== undefined && !Number.isNaN(parseFloat(op)) && parseFloat(op) <= 0.05) return `opacity:${op}`;
  const zero = (x: string | undefined) => x !== undefined && /^0(px|em|rem|%)?$/.test(x);
  if ((zero(v('height')) || zero(v('max-height'))) && v('overflow') === 'hidden') return 'height:0;overflow:hidden';
  if ((zero(v('width')) || zero(v('max-width'))) && v('overflow') === 'hidden') return 'width:0;overflow:hidden';
  const pos = v('position');
  if (pos === 'absolute' || pos === 'fixed') {
    for (const k of ['left', 'top', 'right', 'bottom', 'text-indent']) {
      const n = parseFloat(v(k) ?? '');
      if (!Number.isNaN(n) && n <= -1000) return `${k}:${v(k)}`;
    }
  }
  const indent = parseFloat(v('text-indent') ?? '');
  if (!Number.isNaN(indent) && indent <= -1000) return `text-indent:${v('text-indent')}`;
  const clip = v('clip');
  if (clip && /rect\(\s*0(px)?[\s,]+0(px)?[\s,]+0(px)?[\s,]+0(px)?\s*\)/.test(clip)) return 'clip:rect(0,0,0,0)';
  const cp = v('clip-path');
  if (cp && (/inset\(\s*(50|100)%/.test(cp) || /circle\(\s*0/.test(cp))) return `clip-path:${cp}`;
  return null;
}

/** Inherited style state while walking a document. */
export interface StyleState {
  color?: string; // as written
  background?: string; // innermost background, as written
  fontPx?: number; // set only when tiny
  hidden?: { reason: HiddenReason; note: string };
}

/**
 * Hidden reason for a run in this style, ignoring run length (the run builder applies the ≥ 8-char rule).
 * Order: outright hiding, transparent text, tiny font, low contrast, then (Confluence bodies only, `darkMode`) an explicit
 * colour on the page background that the dark theme leaves invisible.
 */
export function hiddenReasonOf(st: StyleState, opts: { darkMode?: boolean } = {}): { reason: HiddenReason; note: string } | null {
  if (st.hidden) return st.hidden;
  const fg = parseColor(st.color ?? DEFAULT_FG);
  const bg = parseColor(st.background ?? DEFAULT_BG) ?? parseColor(DEFAULT_BG)!;
  if (fg && fg.a <= 0.05) return { reason: 'transparent', note: `colour ${st.color}` };
  if (st.fontPx !== undefined) return { reason: 'tiny-font', note: `font ${Math.round(st.fontPx * 10) / 10}px` };
  if (fg) {
    const ratio = contrastRatio(fg, bg);
    if (ratio < LOW_CONTRAST_RATIO) return { reason: 'low-contrast', note: `contrast ${ratio.toFixed(2)} ${toHex(fg)} on ${toHex(bg)}` };
    // Panel and cell backgrounds are themed too, so only text on the plain page background is checked.
    if (opts.darkMode && st.color !== undefined && st.background === undefined && !DARK_REMAPPED.has(toHex(fg))) {
      const dark = contrastRatio(fg, parseColor(DARK_BG)!);
      if (dark < LOW_CONTRAST_RATIO) return { reason: 'dark-mode', note: `dark theme contrast ${dark.toFixed(2)} ${toHex(fg)} on ${DARK_BG}` };
    }
  }
  return null;
}
