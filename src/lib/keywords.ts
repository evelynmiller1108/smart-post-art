/** 浏览器端可安全引用的输入解析工具（不含账号视觉规则） */
export type StylePref = "auto" | "strict" | "creative";

export function parseKeywords(raw: string): string[] {
  return raw.split(/[,，、]/).map((s) => s.trim()).filter(Boolean);
}
