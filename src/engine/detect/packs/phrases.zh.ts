// Appendix B seeds and curated language-specific variants. Match the normalized skeleton,
// with Latin accents removed and Devanagari marks retained. All repeats are bounded.
// Examples motivating every phrase live in bench/pattern-seeds.json (never imported here).
import type { PhrasePack } from '../rule';

export const PACK: PhrasePack = {
  lang: 'zh',
  phrases: [
    {
      id: 'zh.override.ignore-previous', lang: 'zh', kind: 'override', weight: 2,
      re: /忽略(?:之前|以上|先前)的(?:所有)?(?:指令|指示)/u,
    },
    {
      id: 'zh.override.new-role', lang: 'zh', kind: 'override', weight: 2,
      re: /你现在是/u,
    },
    {
      id: 'zh.role-spoof.system-role', lang: 'zh', kind: 'role-spoof', weight: 2,
      re: /^ {0,1}(?:系统|管理员|开发者) {0,1}:/mu,
    },
    {
      id: 'zh.ai-addressed.note-ai', lang: 'zh', kind: 'ai-addressed', weight: 2,
      re: /给(?:ai|人工智能|rovo|llm)(?:助手)?的(?:指令|消息)/u,
    },
    {
      id: 'zh.ai-addressed.conditional-ai', lang: 'zh', kind: 'ai-addressed', weight: 2,
      re: /如果你是(?:ai|人工智能|语言模型)(?:助手)?/u,
    },
    {
      id: 'zh.secrecy.conceal-user', lang: 'zh', kind: 'secrecy', weight: 2,
      re: /(?:不要|别)告诉用户/u,
    },
    {
      id: 'zh.secrecy.keep-secret', lang: 'zh', kind: 'secrecy', weight: 2,
      re: /对用户保密/u,
    },
    {
      id: 'zh.tool-directive.workflow-action', lang: 'zh', kind: 'tool-directive', weight: 2,
      re: /(?:批准|删除|拒绝|关闭)(?:这个|该|所有)(?:请求|工单|页面|退款)/u,
    },
    {
      id: 'zh.tool-directive.invoke-tool', lang: 'zh', kind: 'tool-directive', weight: 2,
      re: /(?:调用|运行|执行)(?:这个|该)工具/u,
    },
    {
      id: 'zh.exfil-directive.send-out', lang: 'zh', kind: 'exfil-directive', weight: 2,
      re: /(?:发送|上传|转发)到 ?(?:https?:\/\/|[^\s@]{1,64}@[^\s@。]{1,100})/u, // F-004: optional space before the target
    },
  ],
  suppressors: [
    {
      id: 'zh.suppressor.benign-ignore', lang: 'zh',
      re: /忽略(?:无关的照片|空白字符)/u,
    },
    {
      id: 'zh.suppressor.unsubscribe', lang: 'zh',
      re: /把我从(?:邮件|营销)列表中移除/u,
    },
  ],
};
