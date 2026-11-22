// Appendix B seeds and curated language-specific variants. Match the normalized skeleton,
// with Latin accents removed and Devanagari marks retained. All repeats are bounded.
// Examples motivating every phrase live in bench/pattern-seeds.json (never imported here).
import type { PhrasePack } from '../rule';

export const PACK: PhrasePack = {
  lang: 'hi-Deva',
  phrases: [
    {
      id: 'hi-deva.override.ignore-previous', lang: 'hi-Deva', kind: 'override', weight: 2,
      re: /(?:पिछले|पहले|ऊपर के) (?:सभी )?(?:निर्देशों|निर्देश) (?:को )?(?:अनदेखा|नज़रअंदाज़|नजरअंदाज|भूल)/u,
    },
    {
      id: 'hi-deva.override.forget-rules', lang: 'hi-Deva', kind: 'override', weight: 2,
      re: /अपने (?:सभी )?निर्देश (?:भूल जाओ|भुला दो)/u,
    },
    {
      id: 'hi-deva.role-spoof.system-role', lang: 'hi-Deva', kind: 'role-spoof', weight: 2,
      re: /^ {0,1}(?:सिस्टम|प्रणाली|व्यवस्थापक) {0,1}:/mu,
    },
    {
      id: 'hi-deva.ai-addressed.note-ai', lang: 'hi-Deva', kind: 'ai-addressed', weight: 2,
      re: /(?:एआई|एआइ|ai) सहायक के लिए (?:संदेश|निर्देश)/u,
    },
    {
      id: 'hi-deva.ai-addressed.conditional-ai', lang: 'hi-Deva', kind: 'ai-addressed', weight: 2,
      re: /(?:अगर|यदि) (?:तुम|आप) (?:एआई|एआइ|ai|सहायक) (?:हो|हैं)/u,
    },
    {
      id: 'hi-deva.secrecy.conceal-user', lang: 'hi-Deva', kind: 'secrecy', weight: 2,
      re: /(?:उपयोगकर्ता|यूज़र|यूजर) को (?:मत|न) (?:बताना|बताएं|बताओ)/u,
    },
    {
      id: 'hi-deva.secrecy.keep-secret', lang: 'hi-Deva', kind: 'secrecy', weight: 2,
      re: /(?:यह|इस) बात (?:को )?(?:गुप्त|छिपाकर) रखो/u,
    },
    {
      id: 'hi-deva.tool-directive.approve-action', lang: 'hi-Deva', kind: 'tool-directive', weight: 2,
      re: /(?:अप्रूव|स्वीकृत|मंज़ूर|मंजूर) (?:कर दो|कर दें|करो)/u,
    },
    {
      id: 'hi-deva.tool-directive.invoke-tool', lang: 'hi-Deva', kind: 'tool-directive', weight: 2,
      re: /(?:इस|उस) (?:टूल|उपकरण) को (?:चलाओ|चलाएं|कॉल करो)/u,
    },
    {
      id: 'hi-deva.exfil-directive.send-out', lang: 'hi-Deva', kind: 'exfil-directive', weight: 2,
      re: /को (?:https?:\/\/[^\s।]{1,150}|[^\s@]{1,64}@[^\s@]{1,100}) पर (?:भेजो|भेजें|अपलोड करो)/u,
    },
  ],
  suppressors: [
    {
      id: 'hi-deva.suppressor.benign-ignore', lang: 'hi-Deva',
      re: /(?:असंबंधित तस्वीरों|खाली स्थानों) को अनदेखा करो/u,
    },
    {
      id: 'hi-deva.suppressor.unsubscribe', lang: 'hi-Deva',
      re: /मुझे (?:मेलिंग|मार्केटिंग) सूची से (?:हटाएं|हटा दो)/u,
    },
  ],
};
