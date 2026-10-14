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
  const parts = [
    `为自媒体账号「${brand.name}」生成一张竖版3:4社交媒体封面图，栏目：${i.category}。`,
    `封面主标题（中文，清晰可读）：「${i.title}」。`,
    `关键词：${parseKeywords(i.keywords).join("、")}。`,
    `视觉规范：${brand.rules.join("；")}。`,
    `风格偏好：${STYLE_TEXT[i.style]}。`,
  ];
  if (i.referenceSummary) parts.push(i.referenceSummary);
  if (i.extra?.trim()) parts.push(`额外要求：${i.extra.trim()}`);
  return parts.join("\n");
}
