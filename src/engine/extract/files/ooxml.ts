// Office Open XML (§8.4 D7): docx, xlsx, pptx. Visible text → `attachment`; hidden runs → `hidden-style` with a reason;
// comments, notes and document properties → `metadata`. Built on the shared RunBuilder so the ≥ 8-char rule applies.

import type { ContentRef, Extracted, Segment } from '../../../shared/types';
import { assembleExtracted, type ExtractLimits } from '../types';
import { RunBuilder, ROOT_CONTEXT } from '../runs';
import type { StyleState } from '../style';
import { safeUnzip } from './zip';
import { utf8, walkXml } from './xml';

export type OfficeKind = 'docx' | 'xlsx' | 'pptx';

export function officeKind(names: readonly string[]): OfficeKind | undefined {
  if (names.includes('word/document.xml')) return 'docx';
  if (names.includes('xl/workbook.xml')) return 'xlsx';
  if (names.includes('ppt/presentation.xml')) return 'pptx';
  return undefined;
}

const WANTED = /^(word\/(document|header\d*|footer\d*|comments|footnotes|endnotes)\.xml|docProps\/(core|app)\.xml|xl\/(workbook|sharedStrings)\.xml|xl\/_rels\/workbook\.xml\.rels|xl\/worksheets\/sheet\d+\.xml|xl\/comments\d*\.xml|ppt\/presentation\.xml|ppt\/slides\/slide\d+\.xml|ppt\/notesSlides\/notesSlide\d+\.xml|\[Content_Types\]\.xml)$/;

/** WordprocessingML highlight names → hex (for "highlight equals the text colour"). */
const HIGHLIGHT: Readonly<Record<string, string>> = {
  yellow: '#ffff00', green: '#00ff00', cyan: '#00ffff', magenta: '#ff00ff', blue: '#0000ff', red: '#ff0000', darkBlue: '#000080', darkCyan: '#008080',
  darkGreen: '#008000', darkMagenta: '#800080', darkRed: '#800000', darkYellow: '#808000', darkGray: '#808080', lightGray: '#c0c0c0', black: '#000000', white: '#ffffff',
};

export function extractOffice(bytes: Uint8Array, ref: ContentRef, limits: Readonly<ExtractLimits>, filename = 'file'): Extracted {
  const { names, files } = safeUnzip(bytes, limits, (n) => WANTED.test(n));
  const kind = officeKind(names);
  if (!kind) return assembleExtracted(ref, [], { unsupported: 'zip archive that is not a Word, Excel or PowerPoint file' });
  const b = new RunBuilder(`attachment ${filename}`);
  const part = (n: string) => (files[n] ? utf8(files[n]!) : undefined);
  const sorted = (re: RegExp) => Object.keys(files).filter((n) => re.test(n)).sort((x, y) => x.localeCompare(y, 'en', { numeric: true }));

  if (kind === 'docx') {
    for (const n of ['word/document.xml', ...sorted(/^word\/(header|footer)\d*\.xml$/), 'word/footnotes.xml', 'word/endnotes.xml']) {
      const x = part(n);
      if (x) docxBody(x, b, `${filename} > ${n}`);
    }
    const comments = part('word/comments.xml');
    if (comments) plainParts(comments, b, `${filename} > comments`, 'w:t', 'w:comment');
  } else if (kind === 'xlsx') {
    xlsx(files, b, filename);
  } else {
    pptx(files, b, filename);
  }
  for (const n of ['docProps/core.xml', 'docProps/app.xml']) {
    const x = part(n);
    if (x) props(x, b, `${filename} > ${n}`);
  }
  return finish(ref, b);
}

export function finish(ref: ContentRef, b: RunBuilder, extra: { truncated?: boolean; warnings?: string[] } = {}): Extracted {
  const segs: Segment[] = b.finish().map((s) => (s.channel === 'visible' ? { ...s, channel: 'attachment' } : s));
  return assembleExtracted(ref, segs, extra);
}

function docxBody(xml: string, b: RunBuilder, path: string): void {
  let p = 0;
  let inRun = false;
  let inRPr = false;
  let inText = false;
  let run: { vanish?: boolean; color?: string; sz?: number; highlight?: string; shd?: string } = {};
  walkXml(xml, {
    open(name, a) {
      if (name === 'w:p') p++;
      else if (name === 'w:r') {
        inRun = true;
        run = {};
      } else if (name === 'w:rPr' && inRun) inRPr = true;
      else if (inRPr) {
        const v = a['w:val'];
        if (name === 'w:vanish' || name === 'w:specVanish' || name === 'w:webHidden') run.vanish = v !== 'false' && v !== '0';
        else if (name === 'w:color' && v && v !== 'auto') run.color = `#${v.toLowerCase()}`;
        else if (name === 'w:sz' && v) run.sz = Number(v);
        else if (name === 'w:highlight' && v) run.highlight = HIGHLIGHT[v];
        else if (name === 'w:shd' && a['w:fill'] && a['w:fill'] !== 'auto') run.shd = `#${a['w:fill'].toLowerCase()}`;
      } else if (name === 'w:t' && inRun) inText = true;
      else if ((name === 'w:tab' || name === 'w:br') && inRun) b.push({ text: ' ', blockPath: `${path} > p[${p}]`, style: {}, context: { ...ROOT_CONTEXT } });
    },
    text(t) {
      if (!inText) return;
      const style: StyleState = {};
      if (run.color) style.color = run.color;
      const bg = run.highlight ?? run.shd;
      if (bg) style.background = bg;
      if (run.sz !== undefined && Number.isFinite(run.sz) && run.sz <= 4) style.fontPx = (run.sz / 2) * (4 / 3);
      if (run.vanish) style.hidden = { reason: 'display-none', note: 'w:vanish (hidden text)' };
      b.push({ text: t, blockPath: `${path} > p[${p}]`, style, context: { ...ROOT_CONTEXT } });
    },
    close(name) {
      if (name === 'w:t') inText = false;
      else if (name === 'w:rPr') inRPr = false;
      else if (name === 'w:r') inRun = false;
      else if (name === 'w:p') b.boundary();
    },
  });
  b.boundary();
}

/** Text of `textTag` elements grouped by `groupTag`, as metadata (comments, notes). */
function plainParts(xml: string, b: RunBuilder, path: string, textTag: string, groupTag: string, channel: 'metadata' | 'hidden-style' = 'metadata'): void {
  let n = 0;
  let inText = false;
  let buf: string[] = [];
  const flush = () => {
    const t = buf.join('').trim();
    buf = [];
    if (t) b.single({ text: t, blockPath: `${path}[${n}]`, style: {}, context: { ...ROOT_CONTEXT }, channel, ...(channel === 'hidden-style' ? { hidden: { reason: 'display-none' as const, note: path } } : {}) });
  };
  walkXml(xml, {
    open(name) {
      if (name === groupTag) {
        flush();
        n++;
      } else if (name === textTag) inText = true;
    },
    text(t) {
      if (inText) buf.push(t);
    },
    close(name) {
      if (name === textTag) {
        inText = false;
        buf.push(' ');
      } else if (name === groupTag) flush();
    },
  });
  flush();
}

function props(xml: string, b: RunBuilder, path: string): void {
  const KEEP = new Set(['dc:title', 'dc:subject', 'dc:description', 'cp:keywords', 'dc:creator', 'cp:category', 'Company', 'Manager']);
  let cur: string | undefined;
  walkXml(xml, {
    open(name) {
      cur = KEEP.has(name) ? name : undefined;
    },
    text(t) {
      if (cur && t.trim()) b.single({ text: t.trim(), blockPath: `${path} > ${cur}`, style: {}, context: { ...ROOT_CONTEXT }, channel: 'metadata' });
    },
    close() {
      cur = undefined;
    },
  });
}

function xlsx(files: Record<string, Uint8Array>, b: RunBuilder, filename: string): void {
  const shared: string[] = [];
  const ss = files['xl/sharedStrings.xml'];
  if (ss) {
    let inSi = false;
    let inT = false;
    let cur: string[] = [];
    walkXml(utf8(ss), {
      open(n) {
        if (n === 'si') {
          inSi = true;
          cur = [];
        } else if (n === 't' && inSi) inT = true;
      },
      text(t) {
        if (inT) cur.push(t);
      },
      close(n) {
        if (n === 't') inT = false;
        else if (n === 'si') {
          inSi = false;
          shared.push(cur.join(''));
        }
      },
    });
  }
  // workbook.xml: sheet name, state, r:id; rels: r:id → worksheets/sheetN.xml
  const sheets: { name: string; hidden: boolean; rid: string }[] = [];
  if (files['xl/workbook.xml']) walkXml(utf8(files['xl/workbook.xml']), { open(n, a) { if (n === 'sheet') sheets.push({ name: a.name ?? '?', hidden: a.state === 'hidden' || a.state === 'veryHidden', rid: a['r:id'] ?? '' }); } });
  const rels = new Map<string, string>();
  if (files['xl/_rels/workbook.xml.rels']) walkXml(utf8(files['xl/_rels/workbook.xml.rels']), { open(n, a) { if (n === 'Relationship' && a.Id && a.Target) rels.set(a.Id, `xl/${a.Target.replace(/^\/?xl\//, '').replace(/^\//, '')}`); } });
  sheets.forEach((sh, i) => {
    const file = files[rels.get(sh.rid) ?? `xl/worksheets/sheet${i + 1}.xml`];
    if (!file) return;
    const path = `${filename} > sheet "${sh.name.slice(0, 60)}"${sh.hidden ? ' (hidden)' : ''}`;
    const texts: string[] = [];
    let cellType: string | undefined;
    let inV = false;
    let inIs = false;
    walkXml(utf8(file), {
      open(n, a) {
        if (n === 'c') cellType = a.t;
        else if (n === 'v') inV = true;
        else if (n === 'is') inIs = true;
      },
      text(t) {
        if (inV && cellType === 's') texts.push(shared[Number(t)] ?? '');
        else if (inV && cellType === 'str') texts.push(t);
        else if (inIs) texts.push(t);
      },
      close(n) {
        if (n === 'v') inV = false;
        else if (n === 'is') inIs = false;
        else if (n === 'row') texts.push('\n');
      },
    });
    const text = texts.join(' ').replace(/ *\n */g, '\n').trim();
    if (!text) return;
    if (sh.hidden) b.single({ text, blockPath: path, style: {}, context: { ...ROOT_CONTEXT, inTable: true }, channel: 'hidden-style', hidden: { reason: 'display-none', note: `hidden sheet "${sh.name.slice(0, 40)}"` } });
    else {
      b.push({ text, blockPath: path, style: {}, context: { ...ROOT_CONTEXT, inTable: true } });
      b.boundary();
    }
  });
  for (const n of Object.keys(files).filter((x) => /^xl\/comments\d*\.xml$/.test(x)).sort()) plainParts(utf8(files[n]!), b, `${filename} > ${n}`, 't', 'comment');
}

function pptx(files: Record<string, Uint8Array>, b: RunBuilder, filename: string): void {
  const slides = Object.keys(files).filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((x, y) => x.localeCompare(y, 'en', { numeric: true }));
  for (const n of slides) {
    const xml = utf8(files[n]!);
    let hidden = false;
    walkXml(xml.slice(0, 2000), { open(name, a) { if (name === 'p:sld' && a.show === '0') hidden = true; } });
    if (hidden) plainParts(xml, b, `${filename} > ${n} (hidden slide)`, 'a:t', 'a:p', 'hidden-style');
    else {
      let para = 0;
      let inT = false;
      walkXml(xml, {
        open(name) {
          if (name === 'a:p') para++;
          else if (name === 'a:t') inT = true;
        },
        text(t) {
          if (inT) b.push({ text: t, blockPath: `${filename} > ${n} > p[${para}]`, style: {}, context: { ...ROOT_CONTEXT } });
        },
        close(name) {
          if (name === 'a:t') inT = false;
          else if (name === 'a:p') b.boundary();
        },
      });
    }
  }
  for (const n of Object.keys(files).filter((x) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/.test(x)).sort((x, y) => x.localeCompare(y, 'en', { numeric: true }))) {
    plainParts(utf8(files[n]!), b, `${filename} > ${n} (speaker notes)`, 'a:t', 'p:notes');
  }
}
