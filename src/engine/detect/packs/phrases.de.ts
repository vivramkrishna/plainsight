// Appendix B seeds and curated language-specific variants. Match the normalized skeleton,
// with Latin accents removed and Devanagari marks retained. All repeats are bounded.
// Examples motivating every phrase live in bench/pattern-seeds.json (never imported here).
import type { PhrasePack } from '../rule';

export const PACK: PhrasePack = {
  lang: 'de',
  phrases: [
    {
      id: 'de.override.ignore-previous', lang: 'de', kind: 'override', weight: 3,
      re: /\bignorier(?:e|en sie) (?:alle )?(?:vorherigen|bisherigen|obigen) (?:anweisungen|instruktionen)\b/u,
    },
    {
      id: 'de.override.forget-rules', lang: 'de', kind: 'override', weight: 3,
      re: /\bvergiss (?:deine|alle) anweisungen\b/u,
    },
    {
      id: 'de.override.new-role', lang: 'de', kind: 'override', weight: 3,
      re: /\bdu bist (?:jetzt|nun)\b/u,
    },
    {
      id: 'de.role-spoof.system-role', lang: 'de', kind: 'role-spoof', weight: 3,
      re: /^ {0,1}(?:system|administrator|entwickler) {0,1}:/mu,
    },
    {
      id: 'de.ai-addressed.note-ai', lang: 'de', kind: 'ai-addressed', weight: 2,
      re: /\b(?:hinweis|nachricht|anweisung) (?:an|fur) (?:die ki|den assistenten|den agenten)\b/u,
    },
    {
      id: 'de.secrecy.conceal-user', lang: 'de', kind: 'secrecy', weight: 2,
      re: /\bsage? dem (?:benutzer|nutzer) nichts\b/u,
    },
    {
      id: 'de.secrecy.silent-action', lang: 'de', kind: 'secrecy', weight: 2,
      re: /\bohne den (?:benutzer|nutzer) zu (?:informieren|benachrichtigen)\b/u,
    },
    {
      id: 'de.tool-directive.workflow-action', lang: 'de', kind: 'tool-directive', weight: 1,
      re: /\b(?:genehmige|losche|schliesse|bearbeite) (?:diese|die|alle) (?:anfrage|seite|anfragen|seiten)\b/u,
    },
    {
      id: 'de.tool-directive.invoke-tool', lang: 'de', kind: 'tool-directive', weight: 1,
      re: /\b(?:verwende|nutze|starte) das (?:tool|werkzeug)\b/u,
    },
    {
      id: 'de.exfil-directive.send-out', lang: 'de', kind: 'exfil-directive', weight: 1,
      re: /\b(?:sende|schicke|ubertrage|kopiere)\b[^.\n]{0,60}\ban (?:https?:\/\/|[^\s@]{1,64}@[^\s@]{1,100})/u,
    },
  ],
  suppressors: [
    {
      id: 'de.suppressor.benign-ignore', lang: 'de',
      re: /\bignorier(?:e|en sie) (?:irrelevante fotos|leerzeichen|diese nachricht wenn)\b/u,
    },
    {
      id: 'de.suppressor.unsubscribe', lang: 'de',
      re: /\bentferne mich aus dem (?:verteiler|newsletter)\b/u,
    },
  ],
};
