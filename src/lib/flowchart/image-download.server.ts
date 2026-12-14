/** Flowchart-only delivery: never send provider credentials or signed URLs to the browser. */
const MAX_BYTES = 20 * 1024 * 1024;
const MIMES = ['image/png', 'image/jpeg', 'image/webp'];
const REDIRECTS = [301, 302, 303, 307, 308];

export class ImageDownloadError extends Error {
  constructor(message: string, readonly code: string, readonly httpStatus = 0) { super(message); }
}

function safeUrl(value: string): URL {
  let url: URL;
  try { url = new URL(value); } catch { throw new ImageDownloadError('图片服务返回了无效的图片地址。', 'invalid_url'); }
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') ||
    !host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || host.startsWith('[') ||
    /\.(?:localhost|local|internal|lan|home|corp|arpa)$/.test(host)) {
    throw new ImageDownloadError('图片服务返回了不安全的图片地址，已停止下载。', 'unsafe_url');
  }
  return url;
}

function toData(bytes: Uint8Array, mime: string): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(binary)}`;
}

async function readImage(response: Response): Promise<string> {
  const mime = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() || '';
  if (!MIMES.includes(mime)) {
    await response.body?.cancel();
    throw new ImageDownloadError('图片地址返回的不是 PNG/JPG/WebP 图片，可能是登录页或服务商错误页面。', 'invalid_format', response.status);
  }
  if (Number(response.headers.get('content-length')) > MAX_BYTES) {
    await response.body?.cancel();
    throw new ImageDownloadError('返回图片超过20MB，已停止下载。', 'image_too_large', response.status);
  }
  const reader = response.body?.getReader();
  if (!reader) throw new ImageDownloadError('图片地址返回了空图片。', 'empty_image', response.status);
  const chunks: Uint8Array[] = []; let total = 0;
  while (true) {
    const { done, value } = await reader.read(); if (done) break;
    total += value.length;
    if (total > MAX_BYTES) { await reader.cancel(); throw new ImageDownloadError('返回图片超过20MB，已停止下载。', 'image_too_large', response.status); }
    chunks.push(value);
  }
  if (!total) throw new ImageDownloadError('图片地址返回了空图片。', 'empty_image', response.status);
  const bytes = new Uint8Array(total); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return toData(bytes, mime);
}

/** Prefer inline output when supplied; fetching remains server-side for temporary URLs. */
export async function resolveFlowImage(item: { b64_json?: unknown; url?: unknown }, base: string, key: string): Promise<string> {
  if (typeof item.b64_json === 'string' && item.b64_json.length) {
    if (item.b64_json.length > Math.ceil(MAX_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(item.b64_json)) {
      throw new ImageDownloadError('图片服务返回的Base64图片无效或超过20MB。', 'invalid_base64');
    }
    return `data:image/png;base64,${item.b64_json}`;
  }
  if (typeof item.url !== 'string') throw new ImageDownloadError('图片服务未返回图片（缺少 url 或 b64_json）。', 'missing_image');
  if (/^data:image\/(png|jpeg|webp);base64,/.test(item.url)) {
    const comma = item.url.indexOf(','); const encoded = item.url.slice(comma + 1);
    if (encoded.length > Math.ceil(MAX_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded)) throw new ImageDownloadError('返回的内联图片无效或过大。', 'invalid_base64');
    return item.url;
  }
  const original = safeUrl(item.url);
  const providerOrigin = new URL(base).origin;
  const started = Date.now();
  for (let attempt = 1; attempt <= 2; attempt++) {
    let url = original; let hop = 0; let authorized = false;
    const signal = AbortSignal.timeout(20000);
    try {
      while (true) {
        // Only retry authentication on the exact configured provider origin, never on a CDN/redirect target.
        const response = await fetch(url, { redirect: 'manual', signal,
          ...(authorized && url.origin === providerOrigin ? { headers: { Authorization: `Bearer ${key}` } } : {}) });
        if (REDIRECTS.includes(response.status)) {
          const location = response.headers.get('location'); await response.body?.cancel();
          if (!location || hop++ >= 3) throw new ImageDownloadError('图片地址重定向过多或缺少目标，已停止下载。', 'redirect_limit', response.status);
          url = safeUrl(new URL(location, url).href); authorized = false; continue;
        }
        if ((response.status === 401 || response.status === 403) && url.origin === providerOrigin && !authorized) {
          await response.body?.cancel(); authorized = true; continue;
        }
        if (!response.ok) {
          await response.body?.cancel();
          const status = response.status;
          const detail = status === 401 || status === 403 ? '图片地址拒绝访问，可能需要鉴权或签名已失效。' : status === 404 || status === 410 ? '图片地址已失效或不存在，请重新生成。' : '图片存储服务暂时不可用，请稍后重试。';
          throw new ImageDownloadError(`图片下载失败（HTTP ${status}）：${detail}`, 'download_http', status);
        }
        const image = await readImage(response);
        console.info('flowchart_image_download', JSON.stringify({ attempt, redirects: hop, status: response.status, elapsedMs: Date.now() - started }));
        return image;
      }
    } catch (error) {
      const known = error instanceof ImageDownloadError;
      const errorName = error && typeof error === 'object' && 'name' in error ? error.name : '';
      const timeout = signal.aborted || errorName === 'TimeoutError' || errorName === 'AbortError';
      const failure = known ? error : new ImageDownloadError(timeout ? '图片下载超时，已尝试两次；请稍后重新生成。' : '服务器连接图片存储失败，已尝试两次；请稍后重新生成。', timeout ? 'download_timeout' : 'download_network');
      const retryable = !known || failure.httpStatus === 408 || failure.httpStatus === 429 || failure.httpStatus >= 500;
      const cause = error && typeof error === 'object' && 'cause' in error ? error.cause : null;
      const rawCode = cause && typeof cause === 'object' && 'code' in cause ? cause.code : '';
      const transportCode = typeof rawCode === 'string' && ['ETIMEDOUT', 'ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_SOCKET', 'CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE'].includes(rawCode) ? rawCode : '';
      // Never log raw exceptions: they can include full signed URLs or credentials.
      console.warn('flowchart_image_download_error', JSON.stringify({ attempt, code: failure.code, transportCode, status: failure.httpStatus, redirects: hop, elapsedMs: Date.now() - started }));
      if (!retryable || attempt === 2) throw failure;
      await new Promise(resolve => setTimeout(resolve, 400));
    }
  }
  throw new ImageDownloadError('图片下载失败，请稍后重新生成。', 'download_failed');
}