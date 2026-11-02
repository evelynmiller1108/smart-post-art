import { outputSchema, type ScriptOutput } from './model';

export type TextJsonMode = 'strict' | 'prompt';
export type UpstreamInfo = { code: string; type: string; message: string; requestId: string };

const SECRET_PATTERNS: RegExp[] = [
  /Bearer\s+[\w.~+/=-]+/gi,
  /\b(?:sk|pk|rk|ak)-[\w-]{6,}/gi,
  /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g,
  /(api[_-]?key|authorization|cookie|token|secret)\s*[:=]\s*["']?[^\s"',;]+/gi,
  /\b[A-Za-z0-9_-]{32,}\b/g,
];

export function sanitize(value: unknown, limit = 200): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  let text = String(value).replace(/[\r\n\t]+/g, ' ').trim();
  for (const pattern of SECRET_PATTERNS) text = text.replace(pattern, '[已隐藏]');
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

/** Only reads error.code / error.type / error.message / message and request id headers; never returns raw body. */
export function describeUpstreamError(headers: Headers, bodyText: string): UpstreamInfo {
  let body: unknown;
  try { body = JSON.parse(bodyText); } catch { body = undefined; }
  const root = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const err = root['error'];
  const e = err && typeof err === 'object' && !Array.isArray(err) ? (err as Record<string, unknown>) : {};
  const message = e['message'] ?? (typeof err === 'string' ? err : undefined) ?? root['message'];
  const requestId = headers.get('x-request-id') || headers.get('request-id') || headers.get('x-oneapi-request-id') || root['request_id'] || e['request_id'];
  return {
    code: sanitize(e['code'] ?? root['code'], 60),
    type: sanitize(e['type'] ?? root['type'], 60),
    message: sanitize(message, 200),
    requestId: sanitize(requestId, 80),
  };
}

/** True only when the upstream explicitly says response_format / json_object is unsupported. */
export function isJsonModeUnsupported(status: number, info: UpstreamInfo): boolean {
  if (status !== 400 && status !== 422) return false;
  const text = `${info.code} ${info.type} ${info.message}`.toLowerCase();
  return /response_format|json_object|json mode/.test(text) && /unsupported|not support|invalid|unknown|unrecognized|not allowed|不支持|无效/.test(text);
}

export function upstreamUserMessage(status: number, info: UpstreamInfo, mode: TextJsonMode): string {
  const detail = [info.code && `代码 ${info.code}`, info.type && `类型 ${info.type}`, info.message && `说明：${info.message}`, info.requestId && `请求ID ${info.requestId}`].filter(Boolean).join('；');
  const suffix = detail ? `（${detail}）` : '（服务商未返回错误详情）';
  let advice: string;
  if (status === 400 || status === 422) {
    advice = isJsonModeUnsupported(status, info) || mode === 'strict'
      ? '请求参数不被该模型渠道接受。若提示与 response_format/JSON 有关，可在项目设置 → Secrets 添加 TEXT_API_JSON_MODE=prompt 后重试；否则请确认模型名称是否正确。'
      : '请求参数不被该模型渠道接受，请确认模型名称与服务商支持的参数。';
  } else if (status === 401) advice = '文本服务密钥无效或已过期，请到服务商后台核对密钥。';
  else if (status === 403) advice = '密钥无权使用该模型或分组，请在服务商后台确认模型权限。';
  else if (status === 402) advice = '服务商账户余额或额度不足，请充值后重试。';
  else if (status === 404) advice = '服务地址或模型不存在，请核对 TEXT_API_BASE_URL（通常以 /v1 结尾）与 TEXT_API_MODEL。';
  else if (status === 408 || status === 504) advice = '文本服务响应超时，请稍后重试或适当缩短参考资料。';
  else if (status === 429) advice = '服务商限流或额度不足，请稍后重试或检查账户余额。';
  else if (status >= 500) advice = '服务商网关或模型暂时异常，这通常不是密钥错误；请稍后重试，若持续出现请携带请求ID联系服务商，或尝试 TEXT_API_JSON_MODE=prompt。';
  else advice = '请检查文本服务配置。';
  return `文本服务返回错误（HTTP ${status}）：${advice}${suffix}`;
}

/** Tolerates a surrounding ```json fence or short preamble, but still requires exactly the 3 string fields. */
export function parseScriptOutput(content: string): ScriptOutput | null {
  let text = content.trim();
  const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced?.[1] !== undefined) text = fenced[1].trim();
  if (!text.startsWith('{')) {
    const start = text.indexOf('{'); const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    text = text.slice(start, end + 1);
  }
  let obj: unknown;
  try { obj = JSON.parse(text); } catch { return null; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  const record = obj as Record<string, unknown>;
  if (!['basic_info', 'narration', 'quality_check'].every((k) => typeof record[k] === 'string')) return null;
  const parsed = outputSchema.safeParse(obj);
  return parsed.success ? parsed.data : null;
}

export function logUpstream(event: string, fields: Record<string, string | number | boolean>) {
  console.warn(JSON.stringify({ event, ...fields }));
}
