import { createFileRoute } from "@tanstack/react-router";
import { BG_TYPES, clampVideo, type BgType } from "@/lib/background/layout";
import { z } from "zod";
import { MAX_IMAGE_BYTES, MAX_REQUEST_BYTES, validateCount, validateImage, validateTotalBytes } from "@/lib/background/uploads";

type Img = { dataUrl: string; name?: string };
interface Body {
  type?: string; name?: string; slogan?: string; date?: string; place?: string; extra?: string;
  video?: { x?: number; y?: number; w?: number; h?: number };
  kv?: Img; kvs?: Img[]; logos?: Img[]; assets?: Img[];
}

const imgSchema = z.object({ dataUrl: z.string().max(Math.ceil(MAX_IMAGE_BYTES / 3) * 4 + 64, "单张图片不得超过8MB"), name: z.string().max(255).optional() });
const bodySchema = z.object({
  type: z.string().max(40).optional(), name: z.string().max(40).optional(), slogan: z.string().max(40).optional(),
  date: z.string().max(30).optional(), place: z.string().max(40).optional(), extra: z.string().max(400).optional(),
  video: z.object({ x: z.number().finite().optional(), y: z.number().finite().optional(), w: z.number().finite().optional(), h: z.number().finite().optional() }).optional(),
  kv: imgSchema.optional(), kvs: z.array(imgSchema).optional(), logos: z.array(imgSchema).optional(), assets: z.array(imgSchema).optional(),
});

async function readBoundedJson(request: Request): Promise<unknown> {
  const tooLarge = () => new Error("请求过大：所有图片合计最多20MB，请压缩或减少图片后重试");
  if (Number(request.headers.get("content-length")) > MAX_REQUEST_BYTES) throw tooLarge();
  const reader = request.body?.getReader();
  if (!reader) throw new Error("请求格式错误");
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_REQUEST_BYTES) { await reader.cancel(); throw tooLarge(); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { throw new Error("请求格式错误"); }
}

const SIZES = ["1024x1792", "1024x1536"];
const reply = (error: string, status = 400) => Response.json({ error }, { status });
const short = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

function toBlob(d: string): Blob {
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(d);
  if (!m) throw new Error("参考图格式无效，仅支持 PNG/JPEG/WebP");
  const mime = m[1];
  const encoded = m[2];
  if (!mime || !encoded) throw new Error("参考图格式无效");
  if (encoded.length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) throw new Error("单张图片不得超过8MB，请压缩后重试");
  let bin: string;
  try { bin = atob(encoded); } catch { throw new Error("参考图编码无效，请重新上传"); }
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  validateImage(arr, mime);
  return new Blob([arr], { type: mime });
}

async function readError(res: Response) {
  const t = await res.text();
  try { const j = JSON.parse(t); return j?.error?.message || j?.message || t; } catch { return t || res.statusText; }
}

export const Route = createFileRoute("/api/background")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let b: Body;
        try {
          const parsed = bodySchema.safeParse(await readBoundedJson(request));
          if (!parsed.success) return reply(`请求字段无效：${parsed.error.issues[0]?.message || "请检查图片和表单"}`);
          b = parsed.data;
        } catch (e) { const message = (e as Error).message; return reply(message, message.startsWith("请求过大") ? 413 : 400); }
        const kvs = b.kvs ?? (b.kv ? [b.kv] : []);
        const type = (BG_TYPES as readonly string[]).includes(b.type ?? "") ? (b.type as BgType) : "其他";
        const logos = b.logos ?? [];
        const assets = b.assets ?? [];
        let files: { blob: Blob; name: string }[];
        try {
          validateCount("kvs", kvs.length, true);
          validateCount("logos", logos.length);
          validateCount("assets", assets.length);
          files = [...kvs, ...logos, ...assets].map((x, i) => ({ blob: toBlob(x.dataUrl), name: x.name || `ref-${i}.png` }));
          validateTotalBytes(files.reduce((sum, file) => sum + file.blob.size, 0));
        } catch (e) { return reply((e as Error).message); }

        const key = process.env["IMAGE_API_KEY"];
        if (!key) return reply("图片服务未配置密钥，请在 项目设置 → Secrets 添加 IMAGE_API_KEY。", 503);
        if (process.env["IMAGE_API_SUPPORTS_EDITS"] !== "true")
          return reply("当前图片服务未开启参考图输入（IMAGE_API_SUPPORTS_EDITS 不是 true），无法根据主KV生成背景图，已停止调用。", 501);
        const base = (process.env["IMAGE_API_BASE_URL"] || "https://mee3.ai/v1").replace(/\/+$/, "");
        const model = process.env["IMAGE_API_MODEL"] || "gpt-image-2.5-flare";

        const { buildBackgroundPrompt } = await import("@/lib/background/skill.server");
        const prompt = buildBackgroundPrompt({
          type, name: short(b.name, 40), slogan: short(b.slogan, 40), date: short(b.date, 30), place: short(b.place, 40),
          extra: short(b.extra, 400), video: clampVideo(b.video ?? {}),
          refs: { kv: kvs.length, logo: logos.length, asset: assets.length },
        });

        let last = "";
        for (const size of SIZES) {
          const fd = new FormData();
          fd.append("model", model); fd.append("prompt", prompt); fd.append("size", size); fd.append("n", "1");
          files.forEach((f) => fd.append("image[]", f.blob, f.name));
          let res: Response;
          try {
            res = await fetch(`${base}/images/edits`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd });
          } catch (e) { return reply(`无法连接图片服务：${(e as Error).message}`, 502); }
          if (!res.ok) {
            last = await readError(res);
            if (res.status === 400 && /size/i.test(last)) continue;
            if (res.status === 404 || res.status === 405)
              return reply(`图片服务不支持参考图编辑接口（/images/edits 返回 ${res.status}），无法根据主KV生成。`, 501);
            return reply(`图片服务返回错误（${res.status}）：${last}`, res.status >= 500 ? 502 : res.status);
          }
          const j = await res.json().catch(() => null);
          const item = j?.data?.[0];
          let image: string | null = null;
          if (item?.b64_json) image = `data:image/png;base64,${item.b64_json}`;
          else if (item?.url) {
            const r = await fetch(item.url);
            if (!r.ok) return reply("图片服务返回了地址，但下载失败", 502);
            const buf = new Uint8Array(await r.arrayBuffer());
            let s = "";
            for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
            image = `data:${r.headers.get("content-type") || "image/png"};base64,${btoa(s)}`;
          }
          if (!image) return reply("图片服务未返回图片（缺少 url 或 b64_json）", 502);
          return Response.json({ image, size });
        }
        return reply(`图片服务不支持竖版尺寸：${last}`);
      },
    },
  },
});
