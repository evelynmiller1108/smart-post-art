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
    const safeMessage = (value: string) => value.split(key).join('[已隐藏]').replace(/https?:\/\/[^\s"<>]+/gi, '[图片地址已隐藏]').slice(0, 800);
    for (const size of sizes) {
      let res: Response;
      try {
        res = await fetch(`${base}/images/generations`, {
          method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, prompt, size, n: 1 }), signal: AbortSignal.timeout(120000),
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
      console.info('flowchart_image_response', JSON.stringify({ host: new URL(base).hostname, model, status: res.status, format: item?.b64_json ? 'base64' : typeof item?.url === 'string' && item.url.startsWith('data:') ? 'inline' : item?.url ? 'url' : 'missing' }));
      let image: string;
      const { resolveFlowImage, ImageDownloadError } = await import('@/lib/flowchart/image-download.server');
      try { image = await resolveFlowImage(item || {}, base, key); }
      catch (error) {
        return reply(error instanceof ImageDownloadError ? `${error.message}（${error.code}）` : '图片处理失败，请稍后重新生成。', 502);
      }
      return Response.json({ image, size }, { headers: { 'Cache-Control': 'no-store' } });
    }
    return reply('图片服务不支持所选尺寸。', 400);
  } } },
});