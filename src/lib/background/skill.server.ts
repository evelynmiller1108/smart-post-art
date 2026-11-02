// video-channel-background-design v1.2 服务端内置版：依据用户核对的核心规范，未取得完整ZIP及references/templates。
import { BG_H, BG_W, ZONES, safeOptionalInfo, type BgType, type VideoBox } from "./layout";

export interface BgInput {
  type: BgType;
  name?: string;
  slogan?: string;
  date?: string;
  place?: string;
  extra?: string;
  video: VideoBox;
  refs: { kv: number; logo: number; asset: number };
  review?: { screenshotProvided: boolean; topVerified: boolean };
}

const pct = (v: number, total: number) => `${Math.round((v / total) * 1000) / 10}%`;

const TYPE_RULES: Record<BgType, string> = {
  大会活动: "类型：大会活动。顶部安全处放真实官方Logo（来自上传图）、活动名与主题；底部只延展真实KV视觉，不默认放日期地点。",
  AI产品: "类型：AI产品。顶部放品牌与产品名称；底部放尺寸克制、准确真实的产品图（来自上传的产品图），不得改动机身外观、型号与配色。",
  校园活动: "类型：校园活动。使用用户上传的真实照片元素，不编造建筑、校门或实景。",
  品牌专题: "类型：品牌专题。顶部品牌标识与专题名，底部用KV中的品牌元素收尾，保持品牌气质。",
  其他: "类型：其他。遵循通用视频号承载背景规则。",
};

export function buildBackgroundPrompt(i: BgInput): string {
  const v = i.video;
  const optional = safeOptionalInfo(i.date, i.place, i.review);
  const info = [
    i.name && `名称：「${i.name}」`,
    i.slogan && `主题口号：「${i.slogan}」`,
    optional.date && `日期：「${optional.date}」`,
    optional.place && `地点：「${optional.place}」`,
  ].filter(Boolean);
  const lines = [
    `依据 video-channel-background-design v1.2 核心规范，设计微信视频号「承载背景」竖版图（比例9:16，最终${BG_W}×${BG_H}），不是普通海报。`,
    `前${i.refs.kv}张参考图均为官方主KV（编号第1至第${i.refs.kv}张，最多第5张）：必须综合使用全部KV，归纳品牌配色、标题样式、光效与装饰元素，不要只参考第一张。信息或风格冲突时优先第1张，其余KV用于补充；不得照搬过期、错误或冲突文字，画面文字仅使用下方用户明确提供的信息。保持官方视觉气质，不要强制改成蓝白，不要另起风格。`,
    i.refs.logo ? `随后附有${i.refs.logo}张官方Logo：原样使用，保持图形、文字、比例和颜色，禁止重绘或变形。` : "未提供Logo：画面中不要出现任何Logo或品牌标识。",
    i.refs.asset ? `另附${i.refs.asset}张产品/现场/人物图：只使用其真实外观，不改动产品机身、型号、建筑与人物身份。` : "未提供产品/现场图：不要编造产品、建筑或实景。",
    TYPE_RULES[i.type],
    `先铺一张上下自然连续的完整品牌KV背景：真实KV主色、光雾、弧光、纹理可以跨区渐变和延展。顶部25%（y0–${ZONES.topEnd}）、中部55%（y${ZONES.topEnd}–${ZONES.middleEnd}）、底部20%（y${ZONES.middleEnd}–${BG_H}）仅用于重要信息安全管理，不是三段硬拼。严禁y480/y1536突然硬切、突兀暗板、单调纯色空板、虚构巨大荧光光环舞台；无真实KV依据不得增加舞台或大光环。`,
    `视频将不透明覆盖在 横向${pct(v.x, BG_W)}–${pct(v.x + v.w, BG_W)}、纵向${pct(v.y, BG_H)}–${pct(v.y + v.h, BG_H)} 的区域：该区域内只放低信息量背景、低对比纹理或柔和光效，绝不放文字、Logo、人脸或产品主体。`,
    `顶部区放Logo与标题，完整位于视频区上方并留出安全距离。`,
    `底部20%主要用于品牌视觉延展，不默认承载重要文字；背景光带纹理可上下连续，但真实产品/人物等重要主体的完整轮廓应避开视频及发布UI。`,
    optional.date || optional.place ? "用户已对照真实发布页人工确认顶部安全空位：日期地点仅可放该顶部安全空位，若放不下或与Logo/标题/实际UI冲突，仍必须省略，绝不移到底部。" : "未核验实际发布UI的顶部空位：省略日期地点，不从KV抄录，也不在底部显示。",
    "真实微信视频号发布页的秒数、耳机、地点标签、简介、互动图标也会遮挡画面；仅避开视频框不代表安全，不得声称已自动识别或通过发布UI安全检测。",
    "视频本体默认16:9黑色覆盖模拟仅用于独立质检预览，绝不能画入最终背景。最终背景禁止黑色视频块、视频静帧、平台UI、分区线、安全线、尺寸标签和诊断文字。",
    info.length ? `画面中允许出现且只允许出现以下文字，逐字保留：${info.join("；")}。` : "用户未提供文字信息：画面上不要生成任何标题、口号、日期或地点文字。",
    "少字；禁止无意义的装饰英文、虚构口号、虚构活动信息、型号、水印、页码、二维码。",
    "文字清晰端正，中文无错别字；整体高级、干净，与KV一致。",
  ];
  if (i.extra?.trim()) lines.push(`额外修改要求（不得违反以上规则）：${i.extra.trim()}`);
  return lines.join("\n");
}
