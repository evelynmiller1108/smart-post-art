export interface BrandProfile {
  id: string;
  name: string;
  categories: string[];
  /** true = 占位初始规则，并非正式 Skill 文件 */
  isStarter: boolean;
  rules: string[];
}
