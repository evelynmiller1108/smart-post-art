import { createFileRoute } from "@tanstack/react-router";
import { BG_TYPES, clampVideo, type BgType } from "@/lib/background/layout";

type Img = { dataUrl: string; name?: string };
interface Body {
  type?: string; name?: string; slogan?: string; date?: string; place?: string; extra?: string;
  video?: { x?: number; y?: number; w?: number; h?: number };
  kv?: Img; logos?: Img[]; assets?: Img[];
}

const SIZES = ["1024x1792", "1024x1536"];
const reply = (error: string, status = 400) => Response.json({ error }, { status });
const short = (s: unknown, n: number) => (typeof s === "string" ? s.trim().slice(0, n) : "");

function toBlob(d: string): Blob {
  const m = /^data:(image\/(png|jpeg|jpg|webp));base64,(.+)$/.exec(d);
  if (!m) throw new Error("参考图格式无效，仅支持 PNG/JPEG/WebP");
  const bin = atob(m[3]!);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: m[1]! });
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
        try { b = await request.json(); } catch { return reply("请求格式错误"); }
        if (!b.kv?.dataUrl) return reply("请上传官方主KV图（必填）");
        const type = (BG_TYPES as readonly string[]).includes(b.type ?? "") ? (b.type as BgType) : "其他";
        const logos = (b.logos ?? []).slice(0, 4);
        const assets = (b.assets ?? []).slice(0, 4);

        const key = process.env["IMAGE_API_KEY"];
        if (!key) return reply("图片服务未配置密钥，请在 项目设置 → Secrets 添加 IMAGE_API_KEY。", 503);
        if (process.env["IMAGE_API_SUPPORTS_EDITS"] !== "true")
          return reply("当前图片服务未开启参考图输入（IMAGE_API_SUPPORTS_EDITS 不是 true），无法根据主KV生成背景图，已停止调用。", 501);
        const base = (process.env["IMAGE_API_BASE_URL"] || "https://mee3.ai/v1").replace(/\/+$/, "");
        const model = process.env["IMAGE_API_MODEL"] || "gpt-image-2.5-flare";

        let files: { blob: Blob; name: string }[];
        try {
          files = [b.kv, ...logos, ...assets].map((x, i) => ({ blob: toBlob(x!.dataUrl), name: x!.name || `ref-${i}.png` }));
        } catch (e) { return reply((e as Error).message); }

        const { buildBackgroundPrompt } = await import("@/lib/background/skill.server");
        const prompt = buildBackgroundPrompt({
          type, name: short(b.name, 40), slogan: short(b.slogan, 40), date: short(b.date, 30), place: short(b.place, 40),
          extra: short(b.extra, 400), video: clampVideo(b.video ?? {}),
          refs: { kv: 1, logo: logos.length, asset: assets.length },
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
