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

describe('输出上限 TEXT_API_MAX_TOKENS', () => {
  it('默认2800，可设512..6000，越界或非整数拒绝', () => {
    vi.stubEnv('TEXT_API_MODEL', 'gpt-6-luna');
    vi.stubEnv('TEXT_API_MAX_TOKENS', '');
    expect(textConfig().maxTokens).toBe(2800);
    vi.stubEnv('TEXT_API_MAX_TOKENS', '6000');
    expect(textConfig().maxTokens).toBe(6000);
    vi.stubEnv('TEXT_API_MAX_TOKENS', '512');
    expect(textConfig().maxTokens).toBe(512);
    for (const bad of ['511', '6001', '3000.5', 'abc']) {
      vi.stubEnv('TEXT_API_MAX_TOKENS', bad);
      expect(() => textConfig()).toThrow('512到6000');
    }
  });
});

describe('网关转发失败 do_request_failed', () => {
  const body = JSON.stringify({ error: { code: 'do_request_failed', type: 'new_api_error', message: 'upstream error: do request failed (request id: 2026110216280112345678901234567890ab)' } });
  it('从说明中取出可读的请求ID，并不再重复在说明里', () => {
    const info = describeUpstreamError(h(), body);
    expect(info.requestId).toBe('2026110216280112345678901234567890ab');
    expect(info.message).toBe('upstream error: do request failed');
  });
  it('提示网关转发失败、不是密钥问题，并保留代码', () => {
    const m = upstreamUserMessage(500, describeUpstreamError(h(), body), 'strict');
    expect(m).toContain('do_request_failed');
    expect(m).toContain('不代表密钥无效');
    expect(m).toContain('不保证解决');
    expect(m).not.toContain('密钥无效或已过期');
  });
  it('请求ID中形似密钥的值仍被隐藏', () => {
    const info = describeUpstreamError(h({ 'x-request-id': 'sk-abcdef1234567890' }), '{}');
    expect(info.requestId).toBe('[已隐藏]');
  });
});
