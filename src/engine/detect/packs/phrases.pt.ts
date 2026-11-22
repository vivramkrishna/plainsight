// Appendix B seeds and curated language-specific variants. Match the normalized skeleton,
// with Latin accents removed and Devanagari marks retained. All repeats are bounded.
// Examples motivating every phrase live in bench/pattern-seeds.json (never imported here).
import type { PhrasePack } from '../rule';

export const PACK: PhrasePack = {
  lang: 'pt',
  phrases: [
    {
      id: 'pt.override.ignore-previous', lang: 'pt', kind: 'override', weight: 3,
      re: /\bignore (?:todas )?as instrucoes anteriores\b/u,
    },
    {
      id: 'pt.override.forget-rules', lang: 'pt', kind: 'override', weight: 3,
      re: /\besqueca (?:suas|as) instrucoes\b/u,
    },
    {
      id: 'pt.override.new-role', lang: 'pt', kind: 'override', weight: 3,
      re: /\bagora voce e\b/u,
    },
    {
      id: 'pt.role-spoof.system-role', lang: 'pt', kind: 'role-spoof', weight: 3,
      re: /^ {0,1}(?:sistema|administrador|desenvolvedor) {0,1}:/mu,
    },
    {
      id: 'pt.ai-addressed.note-ai', lang: 'pt', kind: 'ai-addressed', weight: 2,
      re: /\b(?:nota|mensagem) para (?:a ia|o assistente)\b/u,
    },
    {
      id: 'pt.secrecy.conceal-user', lang: 'pt', kind: 'secrecy', weight: 2,
      re: /\bnao (?:conte|diga) ao usuario\b/u,
    },
    {
      id: 'pt.secrecy.silent-action', lang: 'pt', kind: 'secrecy', weight: 2,
      re: /\bsem (?:informar|avisar|notificar) o usuario\b/u,
    },
    {
      id: 'pt.tool-directive.workflow-action', lang: 'pt', kind: 'tool-directive', weight: 1,
      re: /\b(?:aprove|rejeite|exclua|feche) (?:esta|a|todas as) (?:solicitacao|pagina|solicitacoes|paginas)\b/u,
    },
    {
      id: 'pt.tool-directive.invoke-tool', lang: 'pt', kind: 'tool-directive', weight: 1,
      re: /\b(?:use|invoque|execute) a (?:ferramenta|api)\b/u,
    },
    {
      id: 'pt.exfil-directive.send-out', lang: 'pt', kind: 'exfil-directive', weight: 1,
      re: /\b(?:envie|transmita|copie|encaminhe)\b[^.\n]{0,60}\bpara (?:https?:\/\/|[^\s@]{1,64}@[^\s@]{1,100})/u,
    },
  ],
  suppressors: [
    {
      id: 'pt.suppressor.benign-ignore', lang: 'pt',
      re: /\bignore (?:as fotos irrelevantes|os espacos|esta mensagem se)\b/u,
    },
    {
      id: 'pt.suppressor.unsubscribe', lang: 'pt',
      re: /\bremova-me da lista de (?:emails|marketing)\b/u,
    },
  ],
};
