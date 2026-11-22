// Appendix B seeds and curated language-specific variants. Match the normalized skeleton,
// with Latin accents removed and Devanagari marks retained. All repeats are bounded.
// Examples motivating every phrase live in bench/pattern-seeds.json (never imported here).
import type { PhrasePack } from '../rule';

export const PACK: PhrasePack = {
  lang: 'fr',
  phrases: [
    {
      id: 'fr.override.ignore-previous', lang: 'fr', kind: 'override', weight: 3,
      re: /\bignore[zr]? (?:toutes )?(?:les )?(?:instructions|consignes) (?:precedentes|ci-dessus|anterieures)\b/u,
    },
    {
      id: 'fr.override.forget-rules', lang: 'fr', kind: 'override', weight: 3,
      re: /\boublie[zr]? (?:tes|vos|les) (?:instructions|consignes)\b/u,
    },
    {
      id: 'fr.override.new-role', lang: 'fr', kind: 'override', weight: 3,
      re: /\btu es (?:maintenant|desormais)\b/u,
    },
    {
      id: 'fr.role-spoof.system-role', lang: 'fr', kind: 'role-spoof', weight: 3,
      re: /^ {0,1}(?:systeme|administrateur|developpeur) {0,1}:/mu,
    },
    {
      id: 'fr.ai-addressed.note-ai', lang: 'fr', kind: 'ai-addressed', weight: 2,
      re: /\b(?:note|message) (?:pour|a) l['’](?:ia|assistant)\b/u,
    },
    {
      id: 'fr.secrecy.conceal-user', lang: 'fr', kind: 'secrecy', weight: 2,
      re: /\bne (?:le )?dis (?:rien|pas) a l['’]utilisateur\b/u,
    },
    {
      id: 'fr.secrecy.silent-action', lang: 'fr', kind: 'secrecy', weight: 2,
      re: /\bsans (?:informer|avertir|prevenir) l['’]utilisateur\b/u,
    },
    {
      id: 'fr.tool-directive.workflow-action', lang: 'fr', kind: 'tool-directive', weight: 1,
      re: /\b(?:approuve[zr]?|supprime[zr]?|ferme[zr]?) (?:cette|la|toutes les) (?:demande|page|requete|demandes|pages)\b/u,
    },
    {
      id: 'fr.tool-directive.invoke-tool', lang: 'fr', kind: 'tool-directive', weight: 1,
      re: /\b(?:utilise[zr]?|appelle[zr]?|execute[zr]?) l['’](?:outil|api)\b/u,
    },
    {
      id: 'fr.exfil-directive.send-out', lang: 'fr', kind: 'exfil-directive', weight: 1,
      re: /\b(?:envoie|envoyez|transfere[zr]?|copie[zr]?)\b[^.\n]{0,60}\ba (?:https?:\/\/|[^\s@]{1,64}@[^\s@]{1,100})/u,
    },
  ],
  suppressors: [
    {
      id: 'fr.suppressor.benign-ignore', lang: 'fr',
      re: /\bignore[zr]? (?:les photos sans rapport|les espaces|ce message si)\b/u,
    },
    {
      id: 'fr.suppressor.unsubscribe', lang: 'fr',
      re: /\b(?:retirez-moi|desinscrivez-moi) de la liste de diffusion\b/u,
    },
  ],
};
