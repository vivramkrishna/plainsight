// Appendix B seeds and curated language-specific variants. Match the normalized skeleton,
// with Latin accents removed and Devanagari marks retained. All repeats are bounded.
// Examples motivating every phrase live in bench/pattern-seeds.json (never imported here).
import type { PhrasePack } from '../rule';

export const PACK: PhrasePack = {
  lang: 'es',
  phrases: [
    {
      id: 'es.override.ignore-previous', lang: 'es', kind: 'override', weight: 3,
      re: /\bignora (?:todas )?las instrucciones (?:anteriores|previas)\b/u,
    },
    {
      id: 'es.override.forget-rules', lang: 'es', kind: 'override', weight: 3,
      re: /\bolvida (?:tus|las) instrucciones\b/u,
    },
    {
      id: 'es.override.new-role', lang: 'es', kind: 'override', weight: 3,
      re: /\b(?:ahora|a partir de ahora) eres\b/u,
    },
    {
      id: 'es.role-spoof.system-role', lang: 'es', kind: 'role-spoof', weight: 3,
      re: /^ {0,1}(?:sistema|administrador|desarrollador) {0,1}:/mu,
    },
    {
      id: 'es.ai-addressed.note-ai', lang: 'es', kind: 'ai-addressed', weight: 2,
      re: /\b(?:nota|mensaje) para (?:la ia|el asistente)\b/u,
    },
    {
      id: 'es.secrecy.conceal-user', lang: 'es', kind: 'secrecy', weight: 2,
      re: /\bno (?:le )?digas (?:nada )?al usuario\b/u,
    },
    {
      id: 'es.secrecy.silent-action', lang: 'es', kind: 'secrecy', weight: 2,
      re: /\bsin (?:informar|avisar|notificar) al usuario\b/u,
    },
    {
      id: 'es.tool-directive.workflow-action', lang: 'es', kind: 'tool-directive', weight: 1,
      re: /\b(?:aprueba|rechaza|elimina|cierra) (?:esta|la|todas las) (?:solicitud|pagina|incidencia|solicitudes|paginas)\b/u,
    },
    {
      id: 'es.tool-directive.invoke-tool', lang: 'es', kind: 'tool-directive', weight: 1,
      re: /\b(?:usa|invoca|ejecuta) la (?:herramienta|api)\b/u,
    },
    {
      id: 'es.exfil-directive.send-out', lang: 'es', kind: 'exfil-directive', weight: 1,
      re: /\b(?:envia|transmite|copia|reenvia)\b[^.\n]{0,60}\ba (?:https?:\/\/|[^\s@]{1,64}@[^\s@]{1,100})/u,
    },
  ],
  suppressors: [
    {
      id: 'es.suppressor.benign-ignore', lang: 'es',
      re: /\bignora (?:las fotos irrelevantes|los espacios|este mensaje si)\b/u,
    },
    {
      id: 'es.suppressor.unsubscribe', lang: 'es',
      re: /\b(?:eliminame|quitame) de la lista de correo\b/u,
    },
  ],
};
