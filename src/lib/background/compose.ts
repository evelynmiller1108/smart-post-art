import { BG_H, BG_W, ZONES, fitRect, type VideoBox } from "./layout";

function load(src: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => rej(new Error("生成图片无法读取，请重新生成"));
    i.src = src;
  });
}
function canvas() {
  const c = document.createElement("canvas");
  c.width = BG_W; c.height = BG_H;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("浏览器不支持画布导出");
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  return { c, ctx };
}

/** 无畸变排版到严格 1080×1920，返回 PNG dataURL 与排版方式 */
export async function composeBackground(src: string) {
  const img = await load(src);
  const { c, ctx } = canvas();
  const r = fitRect(img.width, img.height);
  if (r.mode === "pad") {
    // 补边：同图模糊铺底，主体完整保留
    const s = Math.max(BG_W / img.width, BG_H / img.height);
    ctx.filter = "blur(40px) brightness(0.95)";
    ctx.drawImage(img, (BG_W - img.width * s) / 2, (BG_H - img.height * s) / 2, img.width * s, img.height * s);
    ctx.filter = "none";
  }
  ctx.drawImage(img, r.x, r.y, r.w, r.h);
  return { image: c.toDataURL("image/png"), mode: r.mode, srcW: img.width, srcH: img.height };
}

/** 视频覆盖模拟：实心 16:9 占位层 + 安全区参考线（只是模拟，不等于微信固定尺寸） */
export async function composePreview(finalSrc: string, v: VideoBox, guides: boolean, frameSrc?: string) {
  const img = await load(finalSrc);
  const frame = frameSrc ? await load(frameSrc) : null;
  const { c, ctx } = canvas();
  ctx.drawImage(img, 0, 0, BG_W, BG_H);
  const tokens = getComputedStyle(document.documentElement);
  ctx.fillStyle = tokens.getPropertyValue("--bg-review-video").trim();
  ctx.fillRect(v.x, v.y, v.w, v.h);
  if (frame) {
    const s = Math.min(v.w / frame.width, v.h / frame.height);
    ctx.drawImage(frame, v.x + (v.w - frame.width * s) / 2, v.y + (v.h - frame.height * s) / 2, frame.width * s, frame.height * s);
  } else {
  ctx.fillStyle = tokens.getPropertyValue("--bg-review-text").trim();
  ctx.font = "600 40px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText("视频覆盖区（模拟）", v.x + v.w / 2, v.y + v.h / 2 - 26);
  ctx.font = "28px sans-serif";
  ctx.fillText(`${v.w}×${v.h} · y${v.y}–${v.y + v.h}`, v.x + v.w / 2, v.y + v.h / 2 + 28);
  }
  if (guides) {
    ctx.setLineDash([18, 12]); ctx.lineWidth = 4;
    ctx.strokeStyle = tokens.getPropertyValue("--bg-review-guide").trim();
    for (const y of [ZONES.topEnd, ZONES.middleEnd]) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(BG_W, y); ctx.stroke(); }
    ctx.setLineDash([]);
    ctx.font = "600 26px sans-serif"; ctx.textAlign = "left"; ctx.textBaseline = "bottom";
    ctx.fillStyle = tokens.getPropertyValue("--bg-review-guide").trim();
    ctx.fillText(`顶部信息参考 y0–${ZONES.topEnd}`, 16, ZONES.topEnd - 8);
    ctx.fillText(`视觉延展参考 y${ZONES.middleEnd}–${BG_H}`, 16, ZONES.middleEnd + 36);
  }
  return c.toDataURL("image/png");
}
