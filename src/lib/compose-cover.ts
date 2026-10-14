import frontierLogo from "@/assets/ai-frontier-lab-logo.png.asset.json";

export const COVER_W = 1086;
export const COVER_H = 1448;
// 与 Skill 中 composite_account_logo.py 一致
const LOGO_WIDTH = 205;
const LOGO_POS = { x: 28, y: 20 };

function load(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片加载失败"));
    img.src = src;
  });
}

/** 缩放到 1086×1448 并（按账号）合成官方账号 Logo，返回 PNG dataURL */
export async function composeCover(src: string, accountLogo?: "frontier"): Promise<string> {
  const img = await load(src);
  const c = document.createElement("canvas");
  c.width = COVER_W; c.height = COVER_H;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const s = Math.max(COVER_W / img.width, COVER_H / img.height);
  const w = img.width * s, h = img.height * s;
  ctx.drawImage(img, (COVER_W - w) / 2, (COVER_H - h) / 2, w, h);
  if (accountLogo === "frontier") {
    const logo = await load(frontierLogo.url).catch(() => {
      throw new Error("账号 Logo 加载失败，已停止交付，请重试");
    });
    const lh = Math.round((logo.height * LOGO_WIDTH) / logo.width);
    ctx.drawImage(logo, LOGO_POS.x, LOGO_POS.y, LOGO_WIDTH, lh);
  }
  return c.toDataURL("image/png");
}
