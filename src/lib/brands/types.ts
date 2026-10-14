/** 可以出现在浏览器端的账号资料：只有账号名、栏目与 Logo 标识，不含任何视觉规则 */
export interface BrandPublic {
  id: string;
  name: string;
  categories: string[];
  /** 需要在出图后用官方原图合成的账号 Logo */
  accountLogo?: "frontier";
}

/** 完整账号档案：视觉规则与栏目文案只在服务端使用，不下发给浏览器 */
export interface BrandProfile extends BrandPublic {
  /** true = 占位初始规则，并非正式 Skill 文件 */
  isStarter: boolean;
  rules: string[];
  /** 各栏目默认底部文案 */
  footerText?: Record<string, string>;
}
