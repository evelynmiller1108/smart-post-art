// 视频号承载背景 Skill（服务端专用）：依据用户提供的 video-channel-background-design SKILL.md 关键规则整理。
// 原压缩包中的参考图等附件尚未导入本项目，后续可放到 src/skills/video-channel-background-design/。
import { BG_H, BG_W, TEXT_BOTTOM_LIMIT, ZONES, type BgType, type VideoBox } from "./layout";

export interface BgInput {
  type: BgType;
  name?: string;
  slogan?: string;
  date?: string;
  place?: string;
  extra?: string;
  video: VideoBox;
  refs: { kv: number; logo: number; asset: number };
}

const pct = (v: number, total: number) => `${Math.round((v / total) * 1000) / 10}%`;

const TYPE_RULES: Record<BgType, string> = {
  大会活动: "类型：大会活动。顶部放真实官方Logo（来自上传图）、活动名与主题；底部可放时间地点（仅当已提供），并带少量取自KV的光效。",
  AI产品: "类型：AI产品。顶部放品牌与产品名称；底部放尺寸克制、准确真实的产品图（来自上传的产品图），不得改动机身外观、型号与配色。",
  校园活动: "类型：校园活动。使用用户上传的真实照片元素，不编造建筑、校门或实景。",
  品牌专题: "类型：品牌专题。顶部品牌标识与专题名，底部用KV中的品牌元素收尾，保持品牌气质。",
  其他: "类型：其他。遵循通用视频号承载背景规则。",
};

export function buildBackgroundPrompt(i: BgInput): string {
  const v = i.video;
  const info = [
    i.name && `名称：「${i.name}」`,
    i.slogan && `主题口号：「${i.slogan}」`,
    i.date && `日期：「${i.date}」`,
    i.place && `地点：「${i.place}」`,
  ].filter(Boolean);
  const lines = [
    `设计一张微信视频号「承载背景」竖版图（比例9:16，最终${BG_W}×${BG_H}），不是普通海报。`,
    `前${i.refs.kv}张参考图均为官方主KV（编号第1至第${i.refs.kv}张，最多第5张）：必须综合使用全部KV，归纳品牌配色、标题样式、光效与装饰元素，不要只参考第一张。信息或风格冲突时优先第1张，其余KV用于补充；不得照搬过期、错误或冲突文字，画面文字仅使用下方用户明确提供的信息。保持官方视觉气质，不要强制改成蓝白，不要另起风格。`,
    i.refs.logo ? `随后附有${i.refs.logo}张官方Logo：原样使用，保持图形、文字、比例和颜色，禁止重绘或变形。` : "未提供Logo：画面中不要出现任何Logo或品牌标识。",
    i.refs.asset ? `另附${i.refs.asset}张产品/现场/人物图：只使用其真实外观，不改动产品机身、型号、建筑与人物身份。` : "未提供产品/现场图：不要编造产品、建筑或实景。",
    TYPE_RULES[i.type],
    `版式分区（自上而下，按画布高度）：顶部主题区 0–${pct(ZONES.topEnd, BG_H)}；中部视频过渡区 ${pct(ZONES.topEnd, BG_H)}–${pct(ZONES.middleEnd, BG_H)}；底部展示区 ${pct(ZONES.middleEnd, BG_H)}–100%。`,
    `视频将不透明覆盖在 横向${pct(v.x, BG_W)}–${pct(v.x + v.w, BG_W)}、纵向${pct(v.y, BG_H)}–${pct(v.y + v.h, BG_H)} 的区域：该区域内只放低信息量背景、低对比纹理或柔和光效，绝不放文字、Logo、人脸或产品主体。`,
    `顶部区放Logo与标题，完整位于视频区上方并留出安全距离。`,
    `底部主体（含光带、花纹的完整轮廓）尽量全部落在底部20%内，不要让主体延伸进视频区。日期地点优先放在底部区的上半部，文字底缘不低于画布高度${pct(TEXT_BOTTOM_LIMIT, BG_H)}处，与底边保持留白。`,
    info.length ? `画面中允许出现且只允许出现以下文字，逐字保留：${info.join("；")}。` : "用户未提供文字信息：画面上不要生成任何标题、口号、日期或地点文字。",
    "少字；禁止无意义的装饰英文、虚构口号、虚构活动信息、型号、水印、页码、二维码。",
    "文字清晰端正，中文无错别字；整体高级、干净，与KV一致。",
  ];
  if (i.extra?.trim()) lines.push(`额外修改要求（不得违反以上规则）：${i.extra.trim()}`);
  return lines.join("\n");
}
