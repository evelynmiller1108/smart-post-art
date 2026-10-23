import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';

const inputSchema = z.object({
  text: z.string().trim().min(1, '请先填写流程内容。').max(12000, '流程内容过长，请控制在 12,000 字以内。'),
  style: z.enum(['business', 'mono', 'tech', 'fresh', 'techinfo']),
  direction: z.enum(['LR', 'TB', 'auto']),
});
const reply = (error: string, status: number) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

// Intentionally public, like the existing cover generator: no account/private data.
export const Route = createFileRoute('/api/public/flowchart-image')({
  server: { handlers: { POST: async ({ request }) => {
    const key = process.env['IMAGE_API_KEY'];
    if (!key) return reply('图片服务未配置密钥，请在项目设置 → Secrets 添加 IMAGE_API_KEY。', 503);
    const base = (process.env['IMAGE_API_BASE_URL'] || 'https://mee3.ai/v1').replace(/\/+$/, '');
    const model = process.env['IMAGE_API_MODEL'] || 'gpt-image-2.5-flare';
    let raw: unknown;
    try { raw = await request.json(); } catch { return reply('请求格式错误，请重试。', 400); }
    const parsed = inputSchema.safeParse(raw);
    if (!parsed.success) return reply(parsed.error.issues[0]?.message || '流程参数无效。', 400);
    const { text, style, direction } = parsed.data;
    const { buildImageFlowPrompt } = await import('@/lib/flowchart/image-prompt.server');
    const prompt = buildImageFlowPrompt(text, style, direction);
    const sizes = direction === 'LR' ? ['1536x1024', '1792x1024', '1024x1024'] : direction === 'TB' ? ['1024x1536', '1024x1792', '768x1024', '1024x1024'] : ['1024x1024'];
    const safeMessage = (value: string) => value.split(key).join('[已隐藏]').slice(0, 800);
    for (const size of sizes) {
      let res: Response;
      try {
        res = await fetch(`${base}/images/generations`, {
          method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, prompt, size, n: 1 }),
        });
      } catch { return reply('无法连接图片服务，请检查服务地址或稍后重新生成。', 502); }
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        const message = typeof body?.error?.message === 'string' ? body.error.message : typeof body?.message === 'string' ? body.message : '图片服务未提供错误详情。';
        if (res.status === 400 && /\bsize\b/i.test(message) && size !== sizes.at(-1)) continue;
        return reply(`图片服务返回错误（${res.status}）：${safeMessage(message)}`, res.status);
      }
      const data = await res.json().catch(() => null);
      const item = data?.data?.[0];
      let image: string;
      if (typeof item?.b64_json === 'string' && item.b64_json.length) {
        image = `data:image/png;base64,${item.b64_json}`;
      } else if (typeof item?.url === 'string') {
        try {
          const url = new URL(item.url);
          if (url.protocol !== 'https:' || url.username || url.password || url.hostname === 'localhost' || /^(?:127\.|10\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|\[|0\.)/.test(url.hostname)) return reply('图片服务返回了不安全的图片地址。', 502);
          const downloaded = await fetch(url, { redirect: 'error' });
          const mime = downloaded.headers.get('content-type')?.split(';')[0];
          if (!downloaded.ok || !mime || !['image/png', 'image/jpeg', 'image/webp'].includes(mime)) return reply('图片服务返回了图片地址，但图片下载失败或格式无效。', 502);
          const bytes = new Uint8Array(await downloaded.arrayBuffer());
          let binary = '';
          for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          image = `data:${mime};base64,${btoa(binary)}`;
        } catch { return reply('图片服务返回了图片地址，但下载失败。', 502); }
      } else { return reply('图片服务未返回图片（缺少 url 或 b64_json）。', 502); }
      return Response.json({ image, size }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return reply('图片服务不支持所选尺寸。', 400);
  } } },
});