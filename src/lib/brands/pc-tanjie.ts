// 【初始规则 / STARTER RULES】并非原始 SKILL.md。拿到正式 Skill 文件后，直接替换本文件中的 rules 即可。
import type { BrandProfile } from "./types";

export const pcTanjie: BrandProfile = {
  id: "pc-tanjie",
  name: "AI圈PC探姐",
  categories: ["AI探展", "AI资讯", "AI产品", "AI工具", "AI探店", "AI探厂"],
  isStarter: true,
  rules: [
    "真实活动照片主导的纪实风格，画面以现场实拍质感为主",
    "顶部固定简洁标题栏，底部保持极简留白",
    "保留人物主体身份与面部特征，不改变真人长相",
    "禁止编造硬件、产品外观或品牌Logo",
  ],
};
