import { getBrand } from "./brands";

export type StylePref = "auto" | "strict" | "creative";

export interface PromptInput {
  account: string;
  category: string;
  title: string;
  keywords: string;
  style: StylePref;
  extra?: string | undefined;
  referenceSummary?: string | undefined;
}

const STYLE_TEXT: Record<StylePref, string> = {
  auto: "根据主题自动匹配最合适的版式",
  strict: "严格遵守账号模板规范，不做额外发挥",
  creative: "在账号规范内允许更有创意的构图与视觉表达",
};

export function parseKeywords(raw: string): string[] {
  return raw.split(/[,，、]/).map((s) => s.trim()).filter(Boolean);
}

export function buildPrompt(i: PromptInput): string {
  const brand = getBrand(i.account);
  if (!brand) throw new Error("未知账号");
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
