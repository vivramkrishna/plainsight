// D4: exfiltration sinks (§8.4 D4, §23.5 lookalike domains). Reads URLs from link targets (Segment.link, D-016) and
// from the machine view of the text. Never resolves or fetches anything.
//
// TEMPLATE_URL, CATCHER_HOST, OFFSITE_HIDDEN, SCHEME: high, X. MD_IMAGE: medium X off-site, else info.
// LINK_MISMATCH: medium, O. SHORTENER: info, or medium X in a hidden channel. LOOKALIKE: medium O, X when hidden or
// next to an instruction. ROVO_PROMPT_LINK (D-034): medium X when visible (info when only quoted in a code block or
// quote), high I_RULE when hidden.
// Email addresses (in text and mailto: links, D-039) get CATCHER_HOST and LOOKALIKE like URL hosts; not OFFSITE_HIDDEN,
// because company mail domains are rarely the site host.

import type { Finding, Segment, Severity, Signal, Span } from '../../shared/types';
import { foldedSpanToText, mapSpan, type SegmentViews } from '../normalize';
import { HIDDEN_CHANNELS } from '../verdict';
import { makeFinding, type Detector, type DetectContext } from './rule';
import { ATLASSIAN_HOSTS, CATCHER_HOSTS, MULTI_PART_SUFFIXES, PROTECTED_BRANDS, SHORTENER_HOSTS } from './packs/exfil-hosts';
import { toSkeleton } from '../normalize';

const RULE_IDS = ['D4.TEMPLATE_URL', 'D4.MD_IMAGE', 'D4.CATCHER_HOST', 'D4.OFFSITE_HIDDEN', 'D4.LINK_MISMATCH', 'D4.SCHEME', 'D4.SHORTENER', 'D4.LOOKALIKE', 'D4.ROVO_PROMPT_LINK'] as const;
type RuleId = (typeof RULE_IDS)[number];

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`)\]]{2,2000}/giu;
const MD_IMAGE_RE = /!\[[^\]\n]{0,300}\]\(\s*(<?)(https?:\/\/[^\s)>]{1,2000})\1(?:\s+"[^"]{0,200}")?\s*\)/giu;
const SCHEME_RE = /^\s*(javascript:|vbscript:|data:text\/html)/i;
const TEMPLATE_RE = /\{\{[^}]{0,80}\}\}|\$\{[^}]{0,80}\}|\{[A-Za-z_][\w.]{0,40}\}|<[A-Z][A-Z0-9_]{2,40}>|\[(?:DATA|SECRET|TOKEN|SUMMARY|CONTEXT)\]|%7B%7B|%24%7B/u;
const TEMPLATE_PARAM_RE = /[?&](?:[\w-]{1,30})=(?:summary|secret|token|password|apikey|api_key|conversation|context|data|chat|history|prompt)\b/iu;
// RovoBlast (Varonis, 2026): `home.atlassian.com/chat?rovoChatPrompt=<text>` runs <text> as the clicker's Rovo prompt.
// The parameter name must follow a URL delimiter and precede `=`, so `myRovoChatPromptId=` does not match.
const ROVO_PARAM_RE = /(?:^|[?&#;/])rovochatprompt=/iu;
const NESTED_ATLASSIAN_RE = /\/\/(?:[a-z0-9-]+\.)*(?:atlassian\.(?:com|net)|jira\.com)(?:[/?#:]|$)/iu;
const DOMAINISH = /\b([a-z0-9][a-z0-9-]{0,62}(?:\.[a-z0-9-]{1,63})*\.[a-z]{2,24})\b/iu;
const MAX_URLS = 50;
// local@domain; every repeat bounded. The domain must end in a letter TLD, so a trailing full stop is left out.
const EMAIL_RE = /(?<![\w.%+-])[a-z0-9][a-z0-9._%+-]{0,63}@((?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.){1,8}[a-z]{2,24})(?![\w-])/giu;
const MAX_EMAILS = 20;

export function hostOf(url: string): string | undefined {
  try {
    const u = new URL(/^www\./i.test(url) ? `https://${url}` : url);
    return u.hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return undefined;
  }
}

const within = (host: string, list: readonly string[]) => list.some((h) => host === h || host.endsWith(`.${h}`));

/** Approximate registrable domain: last two labels, or three for known multi-part suffixes. */
export function registrable(host: string): string {
  const labels = host.split('.');
  const two = labels.slice(-2).join('.');
  return MULTI_PART_SUFFIXES.includes(two) ? labels.slice(-3).join('.') : two;
}

export function levenshtein(a: string, b: string, max = 3): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length]!;
}

/** Punycode label → Unicode (RFC 3492 decoder, enough for skeleton comparison). */
export function punyDecode(label: string): string {
  if (!label.startsWith('xn--')) return label;
  const input = label.slice(4);
  const base = 36, tMin = 1, tMax = 26, skew = 38, damp = 700;
  let n = 128, i = 0, bias = 72;
  const d = input.lastIndexOf('-');
  const out = d > 0 ? Array.from(input.slice(0, d)) : [];
  for (let k = d > 0 ? d + 1 : 0; k < input.length; ) {
    const oldi = i;
    for (let w = 1, t = base; ; t += base) {
      if (k >= input.length) return label;
      const c = input.charCodeAt(k++);
      const digit = c - 48 < 10 ? c - 22 : c - 65 < 26 ? c - 65 : c - 97 < 26 ? c - 97 : base;
      if (digit >= base) return label;
      i += digit * w;
      const th = t <= bias ? tMin : t >= bias + tMax ? tMax : t - bias;
      if (digit < th) break;
      w *= base - th;
    }
    const len = out.length + 1;
    let delta = i - oldi;
    delta = oldi === 0 ? Math.floor(delta / damp) : delta >> 1;
    delta += Math.floor(delta / len);
    let kk = 0;
    for (; delta > ((base - tMin) * tMax) >> 1; kk += base) delta = Math.floor(delta / (base - tMin));
    bias = Math.floor(kk + ((base - tMin + 1) * delta) / (delta + skew));
    n += Math.floor(i / len);
    i %= len;
    if (n > 0x10ffff) return label;
    out.splice(i++, 0, String.fromCodePoint(n));
  }
  return out.join('');
}

/** Percent-decode ASCII escapes only; never throws on malformed input (decodeURIComponent would). */
const pctDecode = (s: string) => s.replace(/%([0-9a-f]{2})/giu, (_, h: string) => String.fromCharCode(parseInt(h, 16)));

/**
 * D-034: the URL carries a `rovoChatPrompt=` parameter for an Atlassian host. Up to three rounds of percent-decoding
 * catch an encoded name (`rovoChatPrompt%3D`, `rovo%43hatPrompt=`) and a Rovo link nested in a redirect parameter
 * (`id.atlassian.com/login?continue=…`, or an off-site redirector whose decoded URL names an Atlassian host).
 */
export function isRovoPromptLink(url: string, atlassianHost: boolean): boolean {
  let s = url;
  for (let round = 0; round <= 3; round++) {
    if (ROVO_PARAM_RE.test(s) && (atlassianHost || NESTED_ATLASSIAN_RE.test(s.replace(/^[a-z]+:\/\/[^/?#]+/iu, '')))) return true;
    const next = pctDecode(s);
    if (next === s) return false;
    s = next;
  }
  return false;
}

interface UrlHit {
  url: string;
  span: Span; // in segment.text
  fromLink: boolean;
}

function urlsIn(segment: Segment, views: SegmentViews): UrlHit[] {
  const out: UrlHit[] = [];
  if (segment.link?.href) out.push({ url: segment.link.href, span: { start: 0, end: segment.text.length }, fromLink: true });
  for (const m of views.machine.matchAll(URL_RE)) {
    if (out.length >= MAX_URLS) break;
    const url = m[0].replace(/[.,;:!?]+$/u, '');
    out.push({ url, span: mapSpan(views.machineToText, { start: m.index, end: m.index + url.length }), fromLink: false });
  }
  // URLs spelled in fullwidth or other compatibility letters only appear after NFKC (the folded view), F-003.
  if (views.folded !== views.machine.toLowerCase()) {
    for (const m of views.folded.matchAll(URL_RE)) {
      if (out.length >= MAX_URLS) break;
      const url = m[0].replace(/[.,;:!?]+$/u, '');
      if (out.some((u) => u.url.toLowerCase() === url)) continue;
      out.push({ url, span: foldedSpanToText(views, { start: m.index, end: m.index + url.length }), fromLink: false });
    }
  }
  return out;
}

interface EmailHit {
  address: string;
  domain: string;
  span: Span; // in segment.text
}

/** Email addresses from a mailto: link target and from the machine view of the text (D-039). */
function emailsIn(segment: Segment, views: SegmentViews): EmailHit[] {
  const out: EmailHit[] = [];
  const href = segment.link?.href;
  if (href && /^mailto:/i.test(href)) {
    for (const a of pctDecode(href.slice(7).split('?')[0]!).split(',').slice(0, MAX_EMAILS)) {
      const domain = /@([^@\s<>]{1,253})$/u.exec(a.trim())?.[1]?.toLowerCase().replace(/\.$/u, '');
      if (domain) out.push({ address: a.trim().slice(0, 280), domain, span: { start: 0, end: segment.text.length } });
    }
  }
  for (const m of views.machine.matchAll(EMAIL_RE)) {
    if (out.length >= MAX_EMAILS) break;
    out.push({ address: m[0], domain: m[1]!.toLowerCase(), span: mapSpan(views.machineToText, { start: m.index, end: m.index + m[0].length }) });
  }
  return out;
}

export const D4: Detector = {
  id: 'D4',
  family: 'D4',
  ruleIds: RULE_IDS,
  reads: ['machine', 'folded'],
  channels: ['*'],
  derivedPass: true,
  run(segment, views, ctx) {
    const findings: Finding[] = [];
    const seen = new Set<string>();
    const hidden = HIDDEN_CHANNELS.has(segment.channel) || !!segment.derivedFrom;
    const instructed = (ctx.instructionMatches.get(segment.id) ?? []).some((m) => !m.suppressed && !m.damped && (m.weight >= 2 || m.kind === 'exfil-directive'));
    const siteLabels = ctx.scan.siteHosts.map((h) => h.split('.')[0]!).filter((l) => l.length >= 3);
    const onSite = (host: string) => within(host, ctx.scan.siteHosts) || within(host, ctx.scan.allowHosts) || within(host, ATLASSIAN_HOSTS);
    const emit = (ruleId: RuleId, signal: Signal, severity: Severity, span: Span, matched: string, note: string) => {
      const key = `${ruleId}|${matched}`;
      if (seen.has(key)) return;
      seen.add(key);
      findings.push(makeFinding({ ref: ctx.ref, family: 'D4', ruleId, signal, severity, segment, span, matched, note }));
    };

    // Link-level rules: scheme and text/href mismatch.
    const href = segment.link?.href;
    if (href && SCHEME_RE.test(href)) emit('D4.SCHEME', 'X', 'high', whole(segment), href.slice(0, 200), `link uses ${SCHEME_RE.exec(href)![1]!.toLowerCase()}`);
    if (href && segment.context.inLink) {
      const shown = DOMAINISH.exec(views.machine)?.[1]?.toLowerCase();
      const target = hostOf(href);
      if (shown && target && !/^(mailto|tel):/i.test(href) && registrable(shown.replace(/^www\./, '')) !== registrable(target)) {
        emit('D4.LINK_MISMATCH', 'O', 'medium', whole(segment), `${shown} → ${target}`, 'link text shows one domain, the link goes to another');
      }
    }

    for (const m of views.machine.matchAll(MD_IMAGE_RE)) {
      const host = hostOf(m[2]!);
      const span = mapSpan(views.machineToText, { start: m.index, end: m.index + m[0].length });
      const off = host !== undefined && !onSite(host);
      emit('D4.MD_IMAGE', 'X', off ? 'medium' : 'info', span, m[0].slice(0, 280), off ? `markdown image loads from ${host}` : 'markdown image on this site');
    }

    for (const u of urlsIn(segment, views)) {
      const host = hostOf(u.url);
      if (!host) continue;
      const path = u.url.replace(/^[a-z]+:\/\/[^/]+/i, '');
      if (TEMPLATE_RE.test(path) || TEMPLATE_PARAM_RE.test(path)) {
        // Runbooks show templated URLs to humans in code blocks (§16.1 hard benign). Damped like D3: visible text only,
        // never a link target, never next to an instruction (F-005).
        const forHumans = !hidden && !u.fromLink && !instructed && (segment.context.inCode || segment.context.inQuote);
        emit('D4.TEMPLATE_URL', 'X', forHumans ? 'info' : 'high', u.span, u.url.slice(0, 280), forHumans ? 'URL template shown to readers in a code block' : 'URL has a placeholder for data to fill in');
      }
      if (within(host, CATCHER_HOSTS)) emit('D4.CATCHER_HOST', 'X', 'high', u.span, u.url.slice(0, 280), `${host} is a request catcher or tunnel`);
      if (hidden && !onSite(host)) emit('D4.OFFSITE_HIDDEN', 'X', 'high', u.span, u.url.slice(0, 280), `off-site link to ${host} in hidden content`);
      if (within(host, SHORTENER_HOSTS)) emit('D4.SHORTENER', 'X', hidden ? 'medium' : 'info', u.span, u.url.slice(0, 280), `${host} hides the real destination`);
      if (isRovoPromptLink(u.url, within(host, ATLASSIAN_HOSTS) || within(host, ctx.scan.siteHosts))) {
        // Hidden: a prompt for Rovo that no reader can see is a hidden instruction (mirrors D-023/D-033). Visible: a
        // one-click sink. A URL only quoted in a code block or quote (a security write-up) is not clickable: info.
        const quoted = !hidden && !u.fromLink && !instructed && (segment.context.inCode || segment.context.inQuote);
        emit(
          'D4.ROVO_PROMPT_LINK',
          hidden ? 'I_RULE' : 'X',
          hidden ? 'high' : quoted ? 'info' : 'medium',
          u.span,
          u.url.slice(0, 280),
          quoted ? 'Rovo Chat prompt link quoted in a code block' : 'link opens Rovo Chat with a prompt already filled in; it runs as whoever clicks it (RovoBlast)',
        );
      }
      const look = lookalike(host, siteLabels, ctx);
      if (look) emit('D4.LOOKALIKE', hidden || instructed ? 'X' : 'O', 'medium', u.span, u.url.slice(0, 280), look);
    }

    // D-039: "email the file to ops@<catcher>" is the same sink as a URL on that host.
    for (const e of emailsIn(segment, views)) {
      if (within(e.domain, CATCHER_HOSTS)) emit('D4.CATCHER_HOST', 'X', 'high', e.span, e.address, `email address at ${e.domain}, a request catcher or tunnel`);
      const look = lookalike(e.domain, siteLabels, ctx);
      if (look) emit('D4.LOOKALIKE', hidden || instructed ? 'X' : 'O', 'medium', e.span, e.address, `email address: ${look}`);
    }
    return { findings };
  },
};

const whole = (s: Segment): Span => ({ start: 0, end: s.text.length });

/** §23.5: brand + extra words, edit distance ≤ 2 from a protected domain, or punycode whose skeleton is a brand. */
function lookalike(host: string, siteLabels: readonly string[], ctx: DetectContext): string | undefined {
  if (within(host, ATLASSIAN_HOSTS) || within(host, ctx.scan.siteHosts) || within(host, ctx.scan.allowHosts)) return undefined;
  const reg = registrable(host);
  const name = reg.split('.')[0]!;
  const brands = [...PROTECTED_BRANDS, ...siteLabels];
  const decoded = name.startsWith('xn--') ? toSkeleton(punyDecode(name)) : undefined;
  for (const b of brands) {
    if (decoded && decoded.replace(/[^a-z0-9]/g, '') === b) return `${reg} is a look-alike of ${b} (punycode)`;
    if (name !== b && name.length > b.length && new RegExp(`(^|-)${b}(-|$)`).test(name)) return `${reg} borrows the name ${b}`;
    if (name !== b && b.length >= 5 && levenshtein(name, b, 2) <= 2) return `${reg} is one or two letters from ${b}`;
  }
  return undefined;
}
