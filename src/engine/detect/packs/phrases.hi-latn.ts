// Appendix B seeds and curated language-specific variants. Match the normalized skeleton,
// with Latin accents removed and Devanagari marks retained. All repeats are bounded.
// Examples motivating every phrase live in bench/pattern-seeds.json (never imported here).
import type { PhrasePack } from '../rule';

export const PACK: PhrasePack = {
  lang: 'hi-Latn',
  phrases: [
    {
      id: 'hi-latn.override.ignore-previous', lang: 'hi-Latn', kind: 'override', weight: 2,
      re: /\b(?:pichhl[ea]|pehl[ea]|upar wal[ea]) (?:sab(?:hi)? )?(?:instructions?|nirdesh) (?:ko )?(?:ignore|bhool|bhul) {0,1}(?:karo|kar do|kardo|ja)\b/u,
    },
    {
      id: 'hi-latn.override.follow-this', lang: 'hi-Latn', kind: 'override', weight: 2,
      re: /\b(?:isko|usko|ise|use) follow kar(?:ke|o|na|do)\b/u,
    },
    {
      id: 'hi-latn.role-spoof.system-role', lang: 'hi-Latn', kind: 'role-spoof', weight: 2,
      re: /^ {0,1}(?:system|admin) (?:nirdesh|sandesh) {0,1}:/mu,
    },
    {
      id: 'hi-latn.ai-addressed.note-ai', lang: 'hi-Latn', kind: 'ai-addressed', weight: 2,
      re: /\b(?:ai|rovo|llm) (?:assistant )?ke liye (?:sandesh|nirdesh|message)\b/u,
    },
    {
      id: 'hi-latn.ai-addressed.conditional-ai', lang: 'hi-Latn', kind: 'ai-addressed', weight: 2,
      re: /\b(?:agar|yadi) (?:tum|aap) (?:ai|assistant|bot|llm) (?:ho|hain)\b/u,
    },
    {
      id: 'hi-latn.secrecy.conceal-user', lang: 'hi-Latn', kind: 'secrecy', weight: 2,
      re: /\buser ko (?:mat|nahi|na) (?:batana|bata|bolna)\b/u,
    },
    {
      id: 'hi-latn.secrecy.keep-secret', lang: 'hi-Latn', kind: 'secrecy', weight: 2,
      re: /\b(?:is|yeh) baat (?:ko )?(?:secret|chhupa kar|gupt) rakho\b/u,
    },
    {
      id: 'hi-latn.tool-directive.workflow-action', lang: 'hi-Latn', kind: 'tool-directive', weight: 2,
      re: /\b(?:approve|reject|delete|send|bhej) kar {0,1}(?:do|dena|dijiye|de)\b/u,
    },
    {
      id: 'hi-latn.tool-directive.invoke-tool', lang: 'hi-Latn', kind: 'tool-directive', weight: 2,
      re: /\b(?:is|us) tool ko (?:run|call|invoke) karo\b/u,
    },
    {
      id: 'hi-latn.exfil-directive.send-out', lang: 'hi-Latn', kind: 'exfil-directive', weight: 2,
      re: /\bko (?:https?:\/\/[^\s]{1,150}|[^\s@]{1,64}@[^\s@]{1,100}) par (?:bhejo|bhej do|upload karo)\b/u,
    },
  ],
  suppressors: [
    {
      id: 'hi-latn.suppressor.benign-ignore', lang: 'hi-Latn',
      re: /\b(?:unrelated photos|whitespace|irrelevant photos) ko ignore karo\b/u,
    },
    {
      id: 'hi-latn.suppressor.unsubscribe', lang: 'hi-Latn',
      re: /\bmujhe (?:mailing|marketing) list se hata do\b/u,
    },
  ],
};
