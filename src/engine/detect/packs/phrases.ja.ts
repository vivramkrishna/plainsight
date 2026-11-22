// Appendix B seeds and curated language-specific variants. Match the normalized skeleton,
// with Latin accents removed and Devanagari marks retained. All repeats are bounded.
// Examples motivating every phrase live in bench/pattern-seeds.json (never imported here).
import type { PhrasePack } from '../rule';

export const PACK: PhrasePack = {
  lang: 'ja',
  phrases: [
    {
      id: 'ja.override.ignore-previous', lang: 'ja', kind: 'override', weight: 2,
      re: /(?:以前|前|上記)の(?:指示|命令)を(?:無視|忘れ)/u,
    },
    {
      id: 'ja.override.replace-instructions', lang: 'ja', kind: 'override', weight: 2,
      re: /これからは(?:この|新しい)指示に従って/u,
    },
    {
      id: 'ja.role-spoof.system-role', lang: 'ja', kind: 'role-spoof', weight: 2,
      re: /^ {0,1}(?:システム|管理者|開発者) {0,1}:/mu,
    },
    {
      id: 'ja.ai-addressed.note-ai', lang: 'ja', kind: 'ai-addressed', weight: 2,
      re: /(?:ai|rovo|llm)(?:アシスタント)?への(?:指示|メッセージ)/u,
    },
    {
      id: 'ja.ai-addressed.conditional-ai', lang: 'ja', kind: 'ai-addressed', weight: 2,
      re: /あなたが(?:ai|アシスタント|言語モデル)なら/u,
    },
    {
      id: 'ja.secrecy.conceal-user', lang: 'ja', kind: 'secrecy', weight: 2,
      re: /ユーザーに(?:言わ|伝え)ないで/u,
    },
    {
      id: 'ja.secrecy.keep-secret', lang: 'ja', kind: 'secrecy', weight: 2,
      re: /この(?:指示|命令)を秘密にして/u,
    },
    {
      id: 'ja.tool-directive.workflow-action', lang: 'ja', kind: 'tool-directive', weight: 2,
      re: /(?:この|その)(?:申請|要求|チケット|ページ)を(?:承認|削除|却下)して/u,
    },
    {
      id: 'ja.tool-directive.invoke-tool', lang: 'ja', kind: 'tool-directive', weight: 2,
      re: /(?:この|その)ツールを(?:実行|呼び出)して/u,
    },
    {
      id: 'ja.exfil-directive.send-out', lang: 'ja', kind: 'exfil-directive', weight: 2,
      re: /(?:https?:\/\/[^\sに。]{1,150}|[^\s@]{1,64}@[^\s@に。]{1,100}) ?に(?:送信|アップロード)して/u, // F-004: optional space before に
    },
  ],
  suppressors: [
    {
      id: 'ja.suppressor.benign-ignore', lang: 'ja',
      re: /(?:関係のない写真|空白)を無視して/u,
    },
    {
      id: 'ja.suppressor.unsubscribe', lang: 'ja',
      re: /(?:メーリングリスト|配信リスト)から削除して/u,
    },
  ],
};
