export interface BrandProfile {
  id: string;
  name: string;
  categories: string[];
  /** true = 占位初始规则，并非正式 Skill 文件 */
  isStarter: boolean;
  rules: string[];
  /** 需要在出图后用官方原图合成的账号 Logo */
  accountLogo?: "frontier";
  /** 各栏目默认底部文案 */
  footerText?: Record<string, string>;
}
