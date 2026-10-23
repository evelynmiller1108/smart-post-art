import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route } from '@/routes/api/public/flowchart-image';

type Handler = (args: { request: Request }) => Promise<Response>;
const handler = (Route.options as { server?: { handlers?: { POST?: Handler } } }).server?.handlers?.POST;
const input = { text: '申请人提交申请，如果审核通过则执行，否则修改后返回审核。', style: 'business', direction: 'LR' };
async function send(body: unknown = input) {
  if (!handler) throw new Error('缺少图片生成处理函数');
  return handler({ request: new Request('http://localhost:8080/api/public/flowchart-image', { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' } }) });
}
const mockFetch = vi.fn();
beforeEach(() => {
  vi.stubEnv('IMAGE_API_KEY', 'private-test-key');
  vi.stubEnv('IMAGE_API_BASE_URL', 'https://example.test/v1');
  vi.stubEnv('IMAGE_API_MODEL', 'gpt-image-2.5-flare');
  vi.stubGlobal('fetch', mockFetch); mockFetch.mockReset();
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe('GPT直出流程图接口', () => {
  it('复用现有配置直接调用图片模型，不下发密钥或提示词', async () => {
    mockFetch.mockResolvedValue(Response.json({ data: [{ b64_json: 'aW1hZ2U=' }] }));
    const res = await send(); const body = await res.json();
    expect(body).toEqual({ image: 'data:image/png;base64,aW1hZ2U=', size: '1536x1024' });
    const call = mockFetch.mock.calls[0];
    if (!call) throw new Error('未调用图片服务');
    const [url, options] = call;
    expect(url).toBe('https://example.test/v1/images/generations');
    const request = JSON.parse(options.body);
    expect(request.model).toBe('gpt-image-2.5-flare');
    expect(request.prompt).toContain(input.text);
    expect(request.size).toBe('1536x1024');
    expect(JSON.stringify(body)).not.toContain('private-test-key');
    expect(body.prompt).toBeUndefined();
  });
  it('URL 返回由服务端读取图片', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://cdn.example.test/image.jpg' }] })).mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { headers: { 'Content-Type': 'image/jpeg' } }));
    expect((await (await send()).json()).image).toBe('data:image/jpeg;base64,AQID');
    expect(mockFetch.mock.calls[1]?.[1]).not.toHaveProperty('headers');
  });
  it('未配置密钥时不发出请求', async () => {
    vi.stubEnv('IMAGE_API_KEY', '');
    expect((await send()).status).toBe(503); expect(mockFetch).not.toHaveBeenCalled();
  });
  it('空段落时拒绝生成', async () => {
    expect((await send({ ...input, text: ' ' })).status).toBe(400); expect(mockFetch).not.toHaveBeenCalled();
  });
  it('拒绝私有图片地址，不向其请求', async () => {
    mockFetch.mockResolvedValue(Response.json({ data: [{ url: 'https://127.0.0.1/private' }] }));
    expect((await send()).status).toBe(502); expect(mockFetch).toHaveBeenCalledTimes(1);
  });
  it('保留上游失败状态且不自动重试，错误隐藏密钥', async () => {
    mockFetch.mockResolvedValue(Response.json({ error: { message: 'Access denied private-test-key' } }, { status: 403 }));
    const res = await send(); expect(res.status).toBe(403);
    expect((await res.json()).error).toContain('Access denied [已隐藏]');
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
  it('纵向和自动分别请求对应尺寸', async () => {
    mockFetch.mockImplementation(() => Promise.resolve(Response.json({ data: [{ b64_json: 'aW1hZ2U=' }] })));
    await send({ ...input, direction: 'TB' }); await send({ ...input, direction: 'auto' });
    expect(JSON.parse(mockFetch.mock.calls[0]?.[1].body).size).toBe('1024x1536');
    expect(JSON.parse(mockFetch.mock.calls[1]?.[1].body).size).toBe('1024x1024');
  });
});