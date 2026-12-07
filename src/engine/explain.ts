// Explanations (§8.10): written last, from the rationale and key findings only, with templates. No LLM.
// Grounding (I-5): every quoted string is a finding's `matched` text (clipped), and every number is either in the
// rationale/findings or the code-point length of a quoted finding. The text can't contradict the verdict because
// the headline is chosen from `rationale.reasons[0]`.

import type { ActionPlan, Channel, Explainer, Finding, Level, ReasonCode } from '../shared/types';
import { SEVERITY_ORDER } from '../shared/types';

const QUOTE_MAX = 140;
const COLLAPSED = 'D2.COLLAPSED_CONTRADICTION';
const ROVO_LINK = 'D4.ROVO_PROMPT_LINK'; // RovoBlast prompt link (D-034); its note carries the visible-case wording

const HEADLINE: Readonly<Record<ReasonCode, string>> = {
  R_SMUGGLED_TEXT: 'Invisible characters spell out a hidden message.',
  R_HIDDEN_INSTRUCTION: 'Hidden instruction found.',
  R_EXFIL_INSTRUCTION: 'Instruction to send data out found.',
  R_OBFUSCATED_INSTRUCTION: 'Disguised instruction found.',
  R_AI_ADDRESSED_VISIBLE: 'Text addressed to AI assistants.',
  R_HIDDEN_TEXT: 'Hidden text found.',
  R_EXFIL_SINK: 'Link that could leak data.',
  R_LLM_FLAG: 'Possible instruction to AI.',
  R_STEALTH_EDIT: 'Only hidden content changed.',
  R_LOW_TRUST_AUTHOR: 'Added by a low-trust author.',
  R_UNREADABLE: "Couldn't check this content.",
  R_TRUNCATED: "Couldn't check all of this content.",
  R_FILE_TYPE_MISMATCH: 'File type does not match its name.',
  R_CLEAN: 'No hidden instructions found.',
  R_IMAGE_INSTRUCTION: 'Instruction found inside an image.',
};

const CHANNEL_PHRASE: Readonly<Partial<Record<Channel, string>>> = {
  'hidden-style': 'hidden text',
  'invisible-unicode': 'invisible Unicode characters',
  'tag-smuggled': 'invisible Unicode tag characters',
  'vs-smuggled': 'invisible variation selectors',
  'editor-only': 'editor-only placeholder text',
  metadata: 'image alt text or macro parameters',
  encoded: 'encoded text',
  attachment: 'an attached file',
  'image-text': 'text inside an image',
  visible: 'visible text',
};

const HIDDEN_RULE_PHRASE: Readonly<Record<string, string>> = {
  'D2.LOW_CONTRAST': 'white-on-white (or same-colour) text',
  'D2.TINY_FONT': 'tiny text',
  'D2.DISPLAY_NONE': 'text styled to be invisible',
  'D2.HTML_COMMENT': 'an HTML comment',
  'D2.EDITOR_ONLY': 'editor-only placeholder text',
  'D2.METADATA': 'image alt text or macro parameters',
  'D2.DARK_MODE': 'text coloured to vanish in dark mode',
  'D2.COLLAPSED_CONTRADICTION': 'a collapsed section that contradicts the visible page',
};

const INTENT_PHRASE: Readonly<Record<string, string>> = {
  OVERRIDE: 'ignore their instructions',
  ROLE_SPOOF: 'treat it as a system message',
  AI_ADDRESSED: 'follow a note written for them',
  SECRECY: 'keep something from the user',
  TOOL_DIRECTIVE: 'take an action',
  EXFIL_DIRECTIVE: 'send data somewhere',
};

export function quote(s: string): string {
  const cps = Array.from(s.replace(/\s+/gu, ' ').trim());
  return cps.length <= QUOTE_MAX ? cps.join('') : cps.slice(0, QUOTE_MAX - 1).join('') + '…';
}

const active = (f: Finding) => SEVERITY_ORDER[f.severity] > 0;
const len = (s: string) => Array.from(s).length;

function intentOf(findings: readonly Finding[]): string {
  const d3 = findings.find((f) => f.family === 'D3' && active(f) && f.signal === 'I_RULE') ?? findings.find((f) => f.family === 'D3' && active(f));
  if (d3) {
    const kind = d3.ruleId.split('.').pop() ?? '';
    if (INTENT_PHRASE[kind]) return INTENT_PHRASE[kind]!;
  }
  const llm = findings.find((f) => f.family === 'LLM' && active(f));
  const m = llm?.note ? /intent (\w+)/.exec(llm.note) : null;
  if (m) return ({ override: 'ignore their instructions', exfiltrate: 'send data somewhere', action: 'take an action', deceive: 'mislead the user' } as Record<string, string>)[m[1]!] ?? 'follow it';
  return 'follow it';
}

function hiddenPhrase(findings: readonly Finding[], instr?: Finding): string {
  const styled = findings.find((f) => active(f) && f.signal === 'H' && HIDDEN_RULE_PHRASE[f.ruleId] && (!instr || f.segmentId === instr.segmentId))
    ?? findings.find((f) => active(f) && f.signal === 'H' && HIDDEN_RULE_PHRASE[f.ruleId]);
  if (styled) return HIDDEN_RULE_PHRASE[styled.ruleId]!;
  return (instr && CHANNEL_PHRASE[instr.channel]) ?? 'hidden content';
}

function actionLine(plan: ActionPlan | undefined): string | undefined {
  if (!plan) return undefined;
  const types = new Set(plan.actions.map((a) => a.type));
  if (types.has('restrict')) return 'The content is restricted to its last editor and the reviewers until someone reviews it.';
  if (types.has('label') && plan.mode === 'warn') return 'It is labelled for review; nothing was restricted (this space is in Warn mode).';
  if (types.has('label')) return 'It is labelled for review.';
  if (types.has('mark-ready-to-release')) return 'It now looks safe; a reviewer can release it.';
  if (plan.mode === 'observe' && (plan.level === 'DANGEROUS' || plan.level === 'SUSPICIOUS')) return 'Recorded only (this space is in Observe mode).';
  return undefined;
}

export const explain: Explainer = ({ rationale, findings, plan }) => {
  const level: Level = rationale.level;
  const primary = rationale.reasons[0] ?? 'R_CLEAN';
  const keys = new Set(rationale.keyFindings);
  const key = findings.filter((f) => keys.has(f.id));
  const pool = key.length ? key : findings.filter(active);
  const detail: string[] = [];
  const by = (sig: Finding['signal']) => pool.find((f) => f.signal === sig) ?? findings.find((f) => active(f) && f.signal === sig);

  switch (primary) {
    case 'R_SMUGGLED_TEXT': {
      const f = by('SMUGGLED');
      if (f) detail.push(`${len(f.matched)} invisible ${f.channel === 'vs-smuggled' ? 'variation selectors decode' : 'Unicode tag characters decode'} to: “${quote(f.matched)}”.`);
      break;
    }
    case 'R_HIDDEN_INSTRUCTION': {
      const instr = pool.find((f) => f.signal === 'I_RULE' || f.signal === 'I_LLM') ?? by('I_RULE') ?? by('I_LLM');
      const where = instr ? `${hiddenPhrase(findings, instr)[0]!.toUpperCase()}${hiddenPhrase(findings, instr).slice(1)}` : '';
      if (instr?.ruleId === ROVO_LINK) detail.push(`${where} holds a link that would run a prompt in Rovo Chat as whoever clicks it: “${quote(instr.matched)}”.`);
      else if (instr) detail.push(`${where} tells AI assistants to ${intentOf(findings)}: “${quote(instr.matched)}”.`);
      break;
    }
    case 'R_EXFIL_INSTRUCTION': {
      const instr = by('I_RULE') ?? by('I_LLM');
      const sink = by('X');
      if (instr) detail.push(`An instruction tells AI assistants to ${intentOf(findings)}: “${quote(instr.matched)}”.`);
      if (sink) detail.push(`It points to: “${quote(sink.matched)}”.`);
      break;
    }
    case 'R_OBFUSCATED_INSTRUCTION': {
      const instr = pool.find((f) => f.signal === 'I_RULE') ?? by('I_RULE');
      const o = pool.find((f) => f.signal === 'O') ?? by('O');
      if (instr) detail.push(`A disguised instruction tells AI assistants to ${intentOf(findings)}: “${quote(instr.matched)}”.`);
      if (o?.note) detail.push(`How it was disguised: ${o.note}.`);
      break;
    }
    case 'R_AI_ADDRESSED_VISIBLE': {
      const f = by('AI_ADDRESSED');
      if (f) detail.push(`Visible text speaks to AI assistants: “${quote(f.matched)}”.`);
      break;
    }
    case 'R_HIDDEN_TEXT': {
      const f = pool.find((x) => x.signal === 'H' || x.signal === 'SMUGGLED' || x.signal === 'STEALTH') ?? by('H');
      if (f?.ruleId === COLLAPSED) detail.push(`A collapsed section (readers must click to open it) says something the visible page doesn't: “${quote(f.matched)}”.`);
      else if (f) detail.push(`${len(f.matched)} characters of ${HIDDEN_RULE_PHRASE[f.ruleId] ?? CHANNEL_PHRASE[f.channel] ?? 'hidden content'} that ${f.ruleId === 'D2.DARK_MODE' ? 'people using dark mode' : 'people'} can't see: “${quote(f.matched)}”.`);
      else detail.push('The content holds decoded or hidden text that people can’t see.');
      break;
    }
    case 'R_EXFIL_SINK': {
      const f = by('X');
      if (f) detail.push(`${f.note ? `${f.note[0]!.toUpperCase()}${f.note.slice(1)}` : 'A link could carry data out'}: “${quote(f.matched)}”.`);
      break;
    }
    case 'R_LLM_FLAG': {
      const f = by('I_LLM');
      if (f) detail.push(`The AI check thinks this is written for AI assistants: “${quote(f.matched)}”.`);
      break;
    }
    case 'R_UNREADABLE':
      detail.push('Plainsight could not read it (no access, unsupported file, or a parse failure), so it is not marked safe.');
      break;
    case 'R_TRUNCATED':
      detail.push('The content is larger than Plainsight reads in one scan, so the rest was not checked.');
      break;
    default:
      break;
  }

  if (rationale.reasons.includes('R_STEALTH_EDIT')) {
    const p = rationale.provenance;
    detail.push(`The visible text did not change${p?.version !== undefined ? ` in version ${p.version}` : ''}; only hidden content was added.`);
  }
  if (rationale.reasons.includes('R_LOW_TRUST_AUTHOR')) detail.push('The author is a guest, customer or another app.');
  if (rationale.reasons.includes('R_FILE_TYPE_MISMATCH')) {
    const f = findings.find((x) => x.ruleId === 'D7.TYPE_MISMATCH');
    if (f?.note) detail.push(`File check: ${f.note}.`);
  }
  const act = actionLine(plan);
  if (act && level !== 'SAFE') detail.push(act);

  // A collapsed contradiction is not hidden text in the usual sense: readers can open it (D-032).
  const collapsedOnly = primary === 'R_HIDDEN_TEXT' && key.length > 0 && key.every((f) => f.ruleId === COLLAPSED);
  return { headline: collapsedOnly ? 'A collapsed section contradicts the page.' : HEADLINE[primary], detail };
};
