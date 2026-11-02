import { afterEach, describe, expect, it, vi } from 'vitest';
import { describeUpstreamError, isJsonModeUnsupported, parseScriptOutput, sanitize, upstreamUserMessage } from '@/lib/script/upstream.server';
import { textConfig } from '@/lib/script/service.server';

afterEach(() => vi.unstubAllEnvs());
const h = (o: Record<string, string> = {}) => new Headers(o);

describe('上游错误安全解析', () => {
  it('只取 code/type/message 与请求ID', () => {
    const info = describeUpstreamError(h({ 'x-request-id': 'req-123' }), JSON.stringify({ error: { code: 'model_overloaded', type: 'server_error', message: '模型繁忙' }, prompt: '用户原文不应出现' }));
    expect(info).toEqual({ code: 'model_overloaded', type: 'server_error', message: '模型繁忙', requestId: 'req-123' });
  });
  it('隐藏密钥与Authorization并限长', () => {
    const msg = sanitize('Invalid key sk-abcdef1234567890 Bearer abc.def.ghi ' + 'x'.repeat(500));
    expect(msg).not.toContain('sk-abcdef');
    expect(msg).not.toContain('abc.def.ghi');
    expect(msg.length).toBeLessThanOrEqual(201);
  });
  it('非JSON正文不回显原始内容', () => {
    expect(describeUpstreamError(h(), '<html>secret page</html>').message).toBe('');
  });
});

describe('提示与回退判定', () => {
  const none = { code: '', type: '', message: '', requestId: '' };
  it('上游500不被说成密钥错误', () => {
    const m = upstreamUserMessage(500, none, 'strict');
    expect(m).toContain('HTTP 500');
    expect(m).toContain('通常不是密钥错误');
  });
  it('401/403/429分别给出密钥、权限、限流提示', () => {
    expect(upstreamUserMessage(401, none, 'strict')).toContain('密钥无效');
    expect(upstreamUserMessage(403, none, 'strict')).toContain('模型权限');
    expect(upstreamUserMessage(429, none, 'strict')).toContain('限流');
  });
  it('仅在明确不支持 response_format 的400时回退', () => {
    expect(isJsonModeUnsupported(400, { ...none, message: "Unsupported parameter: 'response_format'" })).toBe(true);
    expect(isJsonModeUnsupported(500, { ...none, message: 'response_format unsupported' })).toBe(false);
    expect(isJsonModeUnsupported(400, { ...none, message: 'max_tokens too large' })).toBe(false);
  });
});

describe('三部分JSON严格校验', () => {
  const ok = { basic_info: 'a', narration: 'b', quality_check: 'c' };
  it('接受纯JSON与代码块', () => {
    expect(parseScriptOutput(JSON.stringify(ok))).toEqual(ok);
    expect(parseScriptOutput('```json\n' + JSON.stringify(ok) + '\n```')).toEqual(ok);
  });
  it('缺字段或随意文本被拒绝', () => {
    expect(parseScriptOutput('这是一段口播稿')).toBeNull();
    expect(parseScriptOutput(JSON.stringify({ basic_info: 'a', narration: 'b' }))).toBeNull();
    expect(parseScriptOutput(JSON.stringify({ ...ok, narration: 1 }))).toBeNull();
  });
});

describe('JSON模式配置', () => {
  it('默认 strict，可设为 prompt，其它值拒绝', () => {
    vi.stubEnv('TEXT_API_MODEL', 'gpt-5.6-terra-TH');
    vi.stubEnv('TEXT_API_JSON_MODE', '');
    expect(textConfig().jsonMode).toBe('strict');
    vi.stubEnv('TEXT_API_JSON_MODE', 'prompt');
    expect(textConfig().jsonMode).toBe('prompt');
    vi.stubEnv('TEXT_API_JSON_MODE', 'loose');
    expect(() => textConfig()).toThrow('strict 或 prompt');
  });
});
