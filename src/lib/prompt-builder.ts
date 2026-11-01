import { getBrand } from "./brands";
import { parseKeywords, type StylePref } from "./keywords";

export { parseKeywords, type StylePref };

export interface PromptInput {
  account: string;
  category: string;
  title: string;
  keywords: string;
  style: StylePref;
  extra?: string | undefined;
  referenceSummary?: string | undefined;
  /** 自定义账号：无专属Skill，使用通用规则 + 用户风格说明 */
  customAccount?: { styleDescription?: string | undefined } | undefined;
}

const GENERIC_RULES = [
  "通用自媒体封面规范（该账号未接入专属Skill）",
  "主标题醒目、字号大、最多两行，位于画面上部或视觉中心",
  "构图简洁、主体突出、留白充足，配色统一协调",
  "不得模仿或套用其他账号的专属版式、配色与Logo",
];

const STYLE_TEXT: Record<StylePref, string> = {
  auto: "根据主题自动匹配最合适的版式",
  strict: "严格遵守账号模板规范，不做额外发挥",
  creative: "在账号规范内允许更有创意的构图与视觉表达",
};

/** 仅服务端调用：提示词内含账号视觉规则，不得下发到浏览器 */
export function buildPrompt(i: PromptInput): string {
  const brand = i.customAccount ? undefined : getBrand(i.account);
  if (!brand && !i.customAccount) throw new Error("未知账号");
  if (!brand) {
    const style = i.customAccount?.styleDescription?.trim();
    const parts = [
      `为自媒体账号「${i.account}」生成一张竖版3:4社交媒体封面图，栏目：${i.category}。`,
      `封面主标题（中文，逐字使用，清晰可读）：「${i.title}」。`,
      `关键词（逐字使用）：${parseKeywords(i.keywords).join("、")}。`,
      `视觉规范：${GENERIC_RULES.join("；")}。`,
      ...(style ? [`账号风格说明（用户填写）：${style}`] : []),
      "硬性约束：除标题、关键词、栏目名和账号名外，不得出现任何其他文字；禁止编造大会名称、活动标语、机构名、年份和任何品牌标志。",
      `风格偏好：${STYLE_TEXT[i.style]}。`,
    ];
    if (i.referenceSummary) parts.push(i.referenceSummary);
    if (i.extra?.trim()) parts.push(`额外要求：${i.extra.trim()}`);
    return parts.join("\n");
  }
  const footer = brand.footerText?.[i.category];
  const parts = [
    `为自媒体账号「${brand.name}」生成一张竖版3:4社交媒体封面图，栏目：${i.category}。`,
    `封面主标题（中文，逐字使用，清晰可读）：「${i.title}」。`,
    `关键词（逐字使用）：${parseKeywords(i.keywords).join("、")}。`,
    `视觉规范：${brand.rules.join("；")}。`,
    ...(footer ? [`底部文案：「${footer}」。`] : []),
    "硬性约束：除标题、关键词、栏目名、账号名和底部文案外，不得出现任何其他文字；禁止编造大会名称、活动标语、机构名、年份和任何品牌标志。",
    `风格偏好：${STYLE_TEXT[i.style]}。`,
  ];
  if (i.referenceSummary) parts.push(i.referenceSummary);
  if (i.extra?.trim()) parts.push(`额外要求：${i.extra.trim()}`);
  return parts.join("\n");
}
