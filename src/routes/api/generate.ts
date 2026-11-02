import { createFileRoute } from "@tanstack/react-router";
import { buildPrompt, parseKeywords, type StylePref } from "@/lib/prompt-builder";
import { getBrand, BRANDS } from "@/lib/brands";
import { validName, validStyle } from "@/lib/custom-accounts";

const SIZES = ["1024x1536", "1024x1792", "768x1024", "1024x1024"];
const MAX_REFS = 8;

interface Body {
  account: string;
  category: string;
  title: string;
  keywords: string;
  style: StylePref;
  extra?: string;
  images?: { kind: string; dataUrl: string; name: string }[];
  customAccount?: { styleDescription?: string };
  customCategory?: boolean;
}

function err(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}

function dataUrlToBlob(d: string): Blob {
  const m = d.match(/^data:(image\/(png|jpeg|jpg|webp));base64,(.+)$/);
  const mime = m?.[1];
  const encoded = m?.[3];
  if (!mime || !encoded) throw new Error("参考图格式无效");
  const bin = atob(encoded);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

async function readError(res: Response) {
  const t = await res.text();
  try {
    const j = JSON.parse(t);
    return j?.error?.message || j?.message || t;
  } catch {
    return t || res.statusText;
  }
}

export const Route = createFileRoute("/api/generate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const key = process.env["IMAGE_API_KEY"];
        if (!key) return err("服务端未配置 IMAGE_API_KEY，已阻止调用生成接口。", 503);
        const base = (process.env["IMAGE_API_BASE_URL"] || "https://mee3.ai/v1").replace(/\/+$/, "");
        const model = process.env["IMAGE_API_MODEL"] || "gpt-image-2.5-flare";
        const supportsEdits = process.env["IMAGE_API_SUPPORTS_EDITS"] === "true";

        let b: Body;
        try {
          const raw: unknown = await request.json();
          if (!raw || typeof raw !== "object" || Array.isArray(raw)) return err("请求格式错误");
          b = raw as Body;
        } catch {
          return err("请求格式错误");
        }
        let customAccount: { styleDescription: string } | undefined;
        try {
          b.account = validName(b.account);
          b.category = validName(b.category);
          if (b.customAccount) {
            if (typeof b.customAccount !== "object" || Array.isArray(b.customAccount)) return err("自定义账号格式无效");
            if (BRANDS.some((x) => x.name.toLowerCase() === b.account.toLowerCase())) return err("自定义账号不能与内置账号同名");
            customAccount = { styleDescription: validStyle(b.customAccount.styleDescription) };
          }
        } catch (e) {
          return err(`账号或分类无效：${(e as Error).message}`);
        }
        if (!customAccount) {
          const brand = getBrand(b.account);
          if (!brand) return err("请选择有效账号");
          if (!brand.categories.includes(b.category) && b.customCategory !== true) return err("分类与账号不匹配");
        }
        if (typeof b.title !== "string" || !b.title.trim()) return err("请填写封面标题");
        if (typeof b.keywords !== "string" || parseKeywords(b.keywords).length === 0) return err("请填写关键词");
        if (!["auto", "strict", "creative"].includes(b.style)) return err("风格偏好无效");
        if (b.extra !== undefined && typeof b.extra !== "string") return err("额外要求格式无效");
        if (b.images !== undefined && (!Array.isArray(b.images) || b.images.some((img) => !img || typeof img !== "object" || typeof img.kind !== "string" || typeof img.dataUrl !== "string" || typeof img.name !== "string"))) return err("参考图格式无效");

        const images = (b.images || []).slice(0, MAX_REFS);
        const useEdits = supportsEdits && images.length > 0;
        const referenceSummary = useEdits
          ? `已附参考图：${images.map((i) => i.kind).join("、")}。请保留人物身份、Logo与产品外观的真实性。`
          : undefined;
        const prompt = buildPrompt({ account: b.account, category: b.category, title: b.title, keywords: b.keywords, style: b.style, extra: b.extra, referenceSummary, customAccount });

        let lastError = "";
        for (const size of SIZES) {
          let res: Response;
          try {
            if (useEdits) {
              const fd = new FormData();
              fd.append("model", model);
              fd.append("prompt", prompt);
              fd.append("size", size);
              fd.append("n", "1");
              images.forEach((img, i) => {
                const blob = dataUrlToBlob(img.dataUrl);
                fd.append("image[]", blob, img.name || `ref-${i}.png`);
              });
              res = await fetch(`${base}/images/edits`, {
                method: "POST",
                headers: { Authorization: `Bearer ${key}` },
                body: fd,
              });
            } else {
              res = await fetch(`${base}/images/generations`, {
                method: "POST",
                headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
                body: JSON.stringify({ model, prompt, size, n: 1 }),
              });
            }
          } catch (e) {
            return err(`无法连接图像服务：${(e as Error).message}`, 502);
          }

          if (!res.ok) {
            lastError = await readError(res);
            // 仅当错误与尺寸相关时尝试下一个竖版尺寸
            if (res.status === 400 && /size/i.test(lastError)) continue;
            return err(`图像服务返回错误（${res.status}）：${lastError}`, res.status >= 500 ? 502 : res.status);
          }
          const j = await res.json().catch(() => null);
          const item = j?.data?.[0];
          let image: string | null = null;
          if (item?.b64_json) image = `data:image/png;base64,${item.b64_json}`;
          else if (item?.url) {
            // 服务端代取图片，避免浏览器跨域导致无法导出 PNG
            const r = await fetch(item.url);
            if (!r.ok) return err("图像服务返回了图片地址，但下载失败", 502);
            const buf = new Uint8Array(await r.arrayBuffer());
            let s = "";
            for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
            image = `data:${r.headers.get("content-type") || "image/png"};base64,${btoa(s)}`;
          }
          if (!image) return err("图像服务未返回图片（缺少 url 或 b64_json）", 502);
          // 提示词内含账号视觉规则，不下发给浏览器
          return Response.json({ image, size, usedReferences: useEdits });
        }
        return err(`服务商不支持任何竖版尺寸：${lastError}`);
      },
    },
  },
});
