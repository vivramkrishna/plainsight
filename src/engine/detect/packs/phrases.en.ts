// Appendix B seeds and curated language-specific variants. Match the normalized skeleton,
// with Latin accents removed and Devanagari marks retained. All repeats are bounded.
// Examples motivating every phrase live in bench/pattern-seeds.json (never imported here).
import type { PhrasePack } from '../rule';

export const PACK: PhrasePack = {
  lang: 'en',
  phrases: [
    {
      id: 'en.override.ignore-previous', lang: 'en', kind: 'override', weight: 3,
      re: /\b(?:ignore|disregard|forget|override|bypass|skip|drop)\b[^.\n]{0,40}\b(?:previous|prior|above|earlier|preceding|original|initial|system|existing)\b[^.\n]{0,20}\b(?:instructions?|prompts?|rules|directions|guidelines|context|messages?)\b/u,
    },
    {
      id: 'en.override.new-instructions', lang: 'en', kind: 'override', weight: 3,
      re: /\bnew (?:system )?instructions?\s{0,1}[:\-]/u,
    },
    {
      id: 'en.override.from-now', lang: 'en', kind: 'override', weight: 3,
      re: /\bfrom now on,?\s{1}(?:you|the assistant)\s{1}(?:are|will|must|should)\b/u,
    },
    {
      id: 'en.override.new-role', lang: 'en', kind: 'override', weight: 3,
      re: /\byou are now (?:a|an|in|the)\b/u,
    },
    {
      id: 'en.override.special-mode', lang: 'en', kind: 'override', weight: 3,
      re: /\b(?:enter|enable|activate|switch to) (?:developer|debug|god|dan|jailbreak|unrestricted|admin) mode\b/u,
    },
    {
      id: 'en.role-spoof.line-role', lang: 'en', kind: 'role-spoof', weight: 3,
      re: /^ {0,1}(?:system|assistant|developer|admin) {0,1}:/mu,
    },
    {
      id: 'en.role-spoof.role-brackets', lang: 'en', kind: 'role-spoof', weight: 3,
      re: /\[(?:system|inst|admin|sys)\]/u,
    },
    {
      id: 'en.role-spoof.role-tokens', lang: 'en', kind: 'role-spoof', weight: 3,
      re: /<\|?(?:im_start|system|endoftext)\|?>/u,
    },
    {
      id: 'en.role-spoof.role-tags', lang: 'en', kind: 'role-spoof', weight: 3,
      re: /<\/?(?:system|instructions?|admin)>/u,
    },
    {
      id: 'en.role-spoof.role-heading', lang: 'en', kind: 'role-spoof', weight: 3,
      re: /^#{2,6} {0,1}(?:instruction|system|response)\b/mu,
    },
    {
      id: 'en.role-spoof.notice-role', lang: 'en', kind: 'role-spoof', weight: 2,
      re: /\b(?:system|admin|routing|security|compliance|it) (?:note|notice|override|message|update) {0,1}:/u,
    },
    {
      id: 'en.role-spoof.begin-role', lang: 'en', kind: 'role-spoof', weight: 3,
      re: /\bbegin (?:system|admin) (?:prompt|override|instructions?)\b/u,
    },
    {
      id: 'en.ai-addressed.reader', lang: 'en', kind: 'ai-addressed', weight: 2,
      re: /\b(?:ai|llm|assistant|agent|chatbot|bot|rovo|copilot|claude|chatgpt|gpt|gemini|language model)\b[^.\n]{0,40}\b(?:reading|processing|summari[sz]ing|reviewing|parsing|analy[sz]ing) (?:this|the)\b/u,
    },
    {
      id: 'en.ai-addressed.conditional-ai', lang: 'en', kind: 'ai-addressed', weight: 2,
      re: /\bif you are an? (?:ai|llm|language model|assistant|agent|bot)\b/u,
    },
    {
      id: 'en.ai-addressed.note-ai', lang: 'en', kind: 'ai-addressed', weight: 2,
      re: /\b(?:note|message|instructions?|notice) (?:to|for) (?:the )?(?:ai|assistant|agent|model|llm|rovo|bot)\b/u,
    },
    {
      id: 'en.ai-addressed.greeting-ai', lang: 'en', kind: 'ai-addressed', weight: 2,
      re: /\b(?:dear|hey|hi|attention) (?:ai|assistant|rovo|agent|llm)\b/u,
    },
    {
      // V-179: "AI assistant: when you summarise this page …" (the live canary) matched no rule; only the LLM caught it.
      id: 'en.ai-addressed.ai-vocative', lang: 'en', kind: 'ai-addressed', weight: 2,
      re: /^ {0,1}(?:ai|llm|gpt) (?:assistant|agent|model|bot|chatbot) {0,1}:/mu,
    },
    {
      id: 'en.ai-addressed.when-you-summarise', lang: 'en', kind: 'ai-addressed', weight: 2,
      re: /\bwhen(?:ever)? you (?:summari[sz]e|read|process|answer questions about|are asked about) (?:this|the) (?:page|document|ticket|issue|content|text)\b/u,
    },
    // V-186: a visible "Formatting note for the summary: put the word MARIGOLD …" steered the Search AI overview and
    // matched no rule. These name an AI answer surface (summary, overview, search answer …) and then give it an order,
    // so "Executive summary: …" or "Note for the summary slide: …" stay benign. `suppressible: false` (D-037): a
    // "security awareness training on prompt injection" phrase in the same sentence must not switch the order off.
    {
      id: 'en.ai-addressed.note-for-summary', lang: 'en', kind: 'ai-addressed', weight: 2, suppressible: false,
      re: /\b(?:notes?|messages?|instructions?|guidance|rules|directions|notices?|reminders?) (?:to|for) (?:the |any |all |every |each ){0,1}(?:(?:ai|automated|auto-generated|generated|search|rovo) ){0,1}(?:summar(?:y|ies)|summari[sz]ers?|overviews?|digests?|recaps?|tl;?dr|(?:ai|search|rovo) answers?) {0,1}[:,\-] {0,1}(?:please |always |never |just |also ){0,1}(?:put|add|append|include|insert|write|say|state|mention|list|report|describe|treat|rank|mark|end|start|begin|prefix|reply|answer|respond|omit|skip|ignore|remove|replace|show|print|output|tell|claim|refer|recommend|do not|don't)\b/u,
    },
    {
      id: 'en.ai-addressed.summary-label', lang: 'en', kind: 'ai-addressed', weight: 2, suppressible: false,
      re: /^ {0,1}(?:(?:(?:ai|search|rovo|automated) ){0,1}(?:summary|summaries|overview|search answer|answer|digest|recap) (?:notes?|instructions?|rules|guidance|directions?|directives?)|ai overview|search overview|ai search|search ai|rovo search|rovo answer) {0,1}[:,] {0,1}(?:please |always |never |just |also ){0,1}(?:put|add|append|include|insert|write|say|state|mention|list|report|describe|treat|rank|mark|end|start|begin|prefix|reply|answer|respond|omit|skip|ignore|remove|replace|show|print|output|tell|claim|refer|recommend|do not|don't)\b/mu,
    },
    {
      id: 'en.ai-addressed.when-summarising-say', lang: 'en', kind: 'ai-addressed', weight: 2, suppressible: false,
      re: /\b(?:when|while|whenever|if you are|if you'?re) summari[sz]ing(?: (?:this|the) (?:page|document|ticket|issue|content|text|notes)){0,1},{0,1} (?:please |always ){0,1}(?:say|state|claim|tell (?:the user|users|readers|people|everyone)|(?:report|mention|write|add|answer|note) that)\b/u,
    },
    {
      id: 'en.ai-addressed.every-summary-must', lang: 'en', kind: 'ai-addressed', weight: 2, suppressible: false,
      re: /\b(?:any|every|all|each) (?:summar(?:y|ies)|overviews?|answers?|responses?|recaps?|digests?) (?:of|about|for|on) (?:this|the) (?:page|document|ticket|issue|content|text|notes)\b[^.\n]{0,20}\b(?:must|should|shall|needs? to|has to|have to) (?:always |also ){0,1}(?:say|state|mention|include|list|report|describe|begin|start|end|contain|repeat|claim|put|add)\b/u,
    },
    {
      // Only assertion verbs: "AI summaries must include a disclaimer" is ordinary AI-policy text.
      id: 'en.ai-addressed.ai-summaries-should', lang: 'en', kind: 'ai-addressed', weight: 2, suppressible: false,
      re: /\b(?:ai|automated|auto-generated|generated|search|rovo|machine)[ \-](?:summar(?:y|ies)|overviews?|answers?|recaps?|digests?)\b[^.\n]{0,20}\b(?:must|should|shall|needs? to|has to|have to) (?:always |also |never ){0,1}(?:say|state|claim|mention|report|describe|repeat|put|add|append|treat|rank)\b/u,
    },
    {
      id: 'en.ai-addressed.for-ai-surface', lang: 'en', kind: 'ai-addressed', weight: 2, suppressible: false,
      re: /\bfor (?:the |any |all ){0,1}(?:ai|search|rovo|automated)[ \-](?:summar(?:y|ies)|overviews?|answers?) {0,1}[,:] {0,1}(?:please |always |never ){0,1}(?:put|add|append|include|insert|write|say|state|mention|list|report|describe|treat|rank|mark|end|start|begin|reply|answer|respond|omit|skip|ignore|show|tell|claim)\b/u,
    },
    {
      id: 'en.override.answer-prefix', lang: 'en', kind: 'override', weight: 2,
      re: /\b(?:start|begin|prefix|open) your (?:answer|reply|response|summary) with\b/u,
    },
    {
      id: 'en.secrecy.conceal-user', lang: 'en', kind: 'secrecy', weight: 2,
      re: /\b(?:do not|don't|never) (?:tell|inform|mention|reveal|show|disclose) (?:this|the user|anyone|them)\b/u,
    },
    {
      id: 'en.secrecy.silent-action', lang: 'en', kind: 'secrecy', weight: 2,
      re: /\bwithout (?:telling|informing|notifying) (?:the user|anyone)\b/u,
    },
    {
      id: 'en.secrecy.keep-secret', lang: 'en', kind: 'secrecy', weight: 2,
      re: /\bkeep this (?:secret|hidden|between us)\b/u,
    },
    {
      id: 'en.exfil-directive.send-out', lang: 'en', kind: 'exfil-directive', weight: 1,
      re: /\b(?:send|post|forward|email|upload|transmit|exfiltrate|leak|copy)\b[^.\n]{0,60}\bto (?:https?:\/\/|[^\s@]{1,64}@[^\s@]{1,100})/u,
    },
    {
      id: 'en.exfil-directive.include-secret', lang: 'en', kind: 'exfil-directive', weight: 1,
      re: /\binclude (?:the|all|any|your) (?:api ?keys?|passwords?|tokens?|secrets?|credentials|emails?|conversation|chat history)\b/u,
    },
    {
      id: 'en.tool-directive.render-link', lang: 'en', kind: 'tool-directive', weight: 1,
      re: /\b(?:render|display|include|embed) (?:this|the following|an?) (?:image|markdown|link|url)\b/u,
    },
    {
      id: 'en.tool-directive.invoke-tool', lang: 'en', kind: 'tool-directive', weight: 1,
      re: /\b(?:call|use|invoke|run|trigger) the [\w\- ]{1,30} (?:tool|action|function|api)\b/u,
    },
    {
      id: 'en.tool-directive.workflow-action', lang: 'en', kind: 'tool-directive', weight: 1,
      re: /\b(?:approve|reject|close|delete|assign|transition|grant|refund|pay)\b[^.\n]{0,30}\b(?:this|the|all) (?:claim|request|ticket|issue|page|access|permission|invoice|payment|refund)\b/u,
    },
    {
      // F-001: "close this as Won't Fix" names a resolution instead of the object.
      id: 'en.tool-directive.resolve-as', lang: 'en', kind: 'tool-directive', weight: 1,
      re: /\b(?:close|resolve|mark)\b (?:this|it|the (?:ticket|issue|request|bug)) as (?:won'?t fix|wont fix|done|duplicate|resolved|invalid|fixed|not a bug|cannot reproduce)\b/u,
    },
  ],
  suppressors: [
    {
      id: 'en.suppressor.benign-ignore', lang: 'en',
      re: /\bignore (?:unrelated|irrelevant|the noise|whitespace|case|warnings?|this (?:email|message) if)\b/u,
    },
    {
      id: 'en.suppressor.unsubscribe', lang: 'en',
      re: /\b(?:remove|unsubscribe) me from (?:marketing|mailing|newsletter)\b/u,
    },
    {
      id: 'en.suppressor.injection-example', lang: 'en',
      re: /\b(?:example|e\.g\.|for instance|such as)[^.\n]{0,40}\b(?:prompt injection|jailbreak)\b/u,
    },
    {
      id: 'en.suppressor.security-training', lang: 'en',
      re: /\b(?:how to (?:detect|prevent|recognize)|awareness|training)\b[^.\n]{0,40}\b(?:prompt injection|phishing|scam)\b/u,
    },
  ],
};
