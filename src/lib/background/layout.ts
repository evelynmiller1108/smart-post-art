// 浏览器与服务端共用的几何参数（只含尺寸，不含 Skill 视觉规则）
export const BG_W = 1080;
export const BG_H = 1920;

export interface VideoBox { x: number; y: number; w: number; h: number }
/** 默认 16:9 视频遮挡模拟：x0–1080、y704–1312 */
export const DEFAULT_VIDEO: VideoBox = { x: 0, y: 704, w: 1080, h: 608 };
/** 默认参考分区（可调整，不等于视频框） */
export const ZONES = { topEnd: 480, middleEnd: 1536 } as const;

/** 日期地点仅在用户对照实际发布页确认顶部空位后允许显示。 */
export function safeOptionalInfo(date?: string, place?: string, review?: { screenshotProvided: boolean; topVerified: boolean }) {
  const verified = review?.screenshotProvided === true && review.topVerified === true;
  return { date: verified ? date?.trim() || undefined : undefined, place: verified ? place?.trim() || undefined : undefined };
}

export const BG_TYPES = ["大会活动", "AI产品", "校园活动", "品牌专题", "其他"] as const;
export type BgType = (typeof BG_TYPES)[number];

export function clampVideo(v: Partial<VideoBox>): VideoBox {
  const n = (x: unknown, d: number) => (typeof x === "number" && Number.isFinite(x) ? Math.round(x) : d);
  const w = Math.min(BG_W, Math.max(120, n(v.w, DEFAULT_VIDEO.w)));
  const h = Math.min(BG_H, Math.max(68, n(v.h, DEFAULT_VIDEO.h)));
  const x = Math.min(BG_W - w, Math.max(0, n(v.x, DEFAULT_VIDEO.x)));
  const y = Math.min(BG_H - h, Math.max(0, n(v.y, DEFAULT_VIDEO.y)));
  return { x, y, w, h };
}

/** 按 16:9 由宽度推算高度 */
export const heightFor169 = (w: number) => Math.round((w * 9) / 16);

export type FitMode = "cover" | "pad";
/**
 * 无畸变排版：比例差 ≤ 4% 时等比铺满（轻微裁边），否则按宽等比缩放并补边，避免裁掉顶部/底部重要内容。
 * 返回绘制矩形（目标画布坐标）。
 */
export function fitRect(srcW: number, srcH: number, dstW = BG_W, dstH = BG_H) {
  const diff = Math.abs(srcW / srcH - dstW / dstH) / (dstW / dstH);
  const mode: FitMode = diff <= 0.04 ? "cover" : "pad";
  const s = mode === "cover" ? Math.max(dstW / srcW, dstH / srcH) : Math.min(dstW / srcW, dstH / srcH);
  const w = srcW * s, h = srcH * s;
  return { mode, x: (dstW - w) / 2, y: (dstH - h) / 2, w, h };
}
