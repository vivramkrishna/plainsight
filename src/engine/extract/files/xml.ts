// Minimal streaming XML walk for OOXML / SVG parts (htmlparser2 in xmlMode). Hostile input never throws out.

import { Parser } from 'htmlparser2';

export interface XmlHandlers {
  open?(name: string, attrs: Record<string, string>): void;
  text?(text: string): void;
  close?(name: string): void;
}

export const MAX_XML_DEPTH = 256;

export function walkXml(xml: string, h: XmlHandlers): void {
  let depth = 0;
  const p = new Parser(
    {
      onopentag(name, attrs) {
        depth++;
        if (depth <= MAX_XML_DEPTH) h.open?.(name, attrs);
      },
      ontext(t) {
        if (depth <= MAX_XML_DEPTH) h.text?.(t);
      },
      onclosetag(name) {
        if (depth <= MAX_XML_DEPTH) h.close?.(name);
        depth--;
      },
    },
    { xmlMode: true, decodeEntities: true, recognizeCDATA: true },
  );
  try {
    p.write(xml);
    p.end();
  } catch {
    /* truncated or broken XML: keep what was read */
  }
}

export const utf8 = (b: Uint8Array) => new TextDecoder('utf-8').decode(b);
