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
  it('安全跟随相对重定向，仍由服务器取图且不向CDN泄露密钥', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://cdn.example.test/image?signature=private-signature' }] }))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: '/final.png' } }))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } }));
    const response = await send(); expect(response.status).toBe(200);
    expect(mockFetch.mock.calls[2]?.[0].href).toBe('https://cdn.example.test/final.png');
    expect(mockFetch.mock.calls[2]?.[1]).not.toHaveProperty('headers');
    expect(JSON.stringify(await response.json())).not.toContain('private-signature');
  });
  it('重定向到内网时拒绝，不访问目标', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://cdn.example.test/image' }] }))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: 'https://127.0.0.1/private' } }));
    const response = await send(); expect(response.status).toBe(502);
    expect((await response.json()).error).toContain('unsafe_url'); expect(mockFetch).toHaveBeenCalledTimes(2);
  });
  it('临时网络故障只重试下载，不再次调用图片生成', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://cdn.example.test/image' }] }))
      .mockRejectedValueOnce(new TypeError('fetch failed https://cdn.example.test/image?signature=private-signature'))
      .mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/png' } }));
    expect((await send()).status).toBe(200);
    expect(mockFetch.mock.calls.filter(call => call[1]?.method === 'POST')).toHaveLength(1);
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });
  it('下载超时最多两次，反馈明确且不返回签名地址', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://cdn.example.test/image?signature=private-signature' }] }))
      .mockRejectedValue(new DOMException('private-signature', 'TimeoutError'));
    const response = await send(); expect(response.status).toBe(502);
    const body = await response.json(); expect(body.error).toContain('download_timeout');
    expect(body.error).not.toContain('private-signature'); expect(mockFetch).toHaveBeenCalledTimes(3);
  });
  it('403不重试CDN、不发送密钥，并显示实际HTTP状态', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://cdn.example.test/image' }] }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    const response = await send(); expect(response.status).toBe(502);
    expect((await response.json()).error).toContain('HTTP 403'); expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(mockFetch.mock.calls[1]?.[1]).not.toHaveProperty('headers');
  });
  it('图片仅在服务商同源要求鉴权时安全携带密钥', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://example.test/private-image' }] }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }));
    expect((await send()).status).toBe(200);
    expect(mockFetch.mock.calls[2]?.[1].headers.Authorization).toBe('Bearer private-test-key');
  });
  it('Base64优先于URL，且不再下载临时地址', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ b64_json: 'aW1hZ2U=', url: 'https://cdn.example.test/image' }] }));
    expect((await send()).status).toBe(200); expect(mockFetch).toHaveBeenCalledTimes(1);
  });
  it('支持url字段内联图片，不误当HTTP地址', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'data:image/jpeg;base64,AQID' }] }));
    expect((await (await send()).json()).image).toBe('data:image/jpeg;base64,AQID'); expect(mockFetch).toHaveBeenCalledTimes(1);
  });
  it('非图片与超过20MB图片明确拒绝', async () => {
    for (const headers of [{ 'content-type': 'text/html' }, { 'content-type': 'image/png', 'content-length': String(21 * 1024 * 1024) }]) {
      mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://cdn.example.test/image' }] }))
        .mockResolvedValueOnce(new Response('invalid', { headers }));
      expect((await send()).status).toBe(502);
    }
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });
  it('临时HTTP503重试下载后成功，不重复生图', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://cdn.example.test/image' }] }))
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }));
    expect((await send()).status).toBe(200); expect(mockFetch).toHaveBeenCalledTimes(3);
  });
  it('最多跟随三次跳转，跳转循环不重试', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://cdn.example.test/image' }] }))
      .mockImplementation(() => Promise.resolve(new Response(null, { status: 302, headers: { location: '/image' } })));
    const response = await send(); expect(response.status).toBe(502);
    expect((await response.json()).error).toContain('redirect_limit'); expect(mockFetch).toHaveBeenCalledTimes(5);
  });
  it('已鉴权图片跳转到CDN后移除鉴权信息', async () => {
    mockFetch.mockResolvedValueOnce(Response.json({ data: [{ url: 'https://example.test/private-image' }] }))
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 302, headers: { location: 'https://cdn.example.test/public-image' } }))
      .mockResolvedValueOnce(new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }));
    expect((await send()).status).toBe(200);
    expect(mockFetch.mock.calls[3]?.[1]).not.toHaveProperty('headers');
  });
});