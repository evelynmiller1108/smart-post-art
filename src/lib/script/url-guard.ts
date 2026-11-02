/** Pure SSRF guards for the reference-URL fetcher: public https hostnames only, never IP literals or private ranges. */
const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home', '.corp', '.intranet', '.arpa', '.test', '.invalid', '.example'];
const BLOCKED_HOSTS = ['localhost', 'metadata', 'metadata.google.internal', 'instance-data'];

export function isPrivateIPv4(ip: string): boolean {
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return true;
  const [a, b, c] = m.slice(1, 4).map(Number) as [number, number, number];
  if ([a, b, c, Number(m[4])].some(n => n > 255)) return true;
  return a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 192 && b === 0 && (c === 0 || c === 2)) || (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113);
}

export function isPrivateIPv6(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^\[|\]$/g, '');
  if (v === '::' || v === '::1') return true;
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/); if (mapped) return isPrivateIPv4(mapped[1]!);
  if (v.startsWith('::ffff:') || v.startsWith('64:ff9b:') || v.startsWith('2001:db8') || v.startsWith('2002:')) return true;
  return /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('ff');
}

export function isPrivateIp(ip: string): boolean { return ip.includes(':') ? isPrivateIPv6(ip) : isPrivateIPv4(ip); }

/** Throws a user-facing Chinese error when the URL is not a public https hostname URL. */
export function assertPublicUrl(raw: string): URL {
  let u: URL; try { u = new URL(raw); } catch { throw new Error('链接格式无效'); }
  if (u.protocol !== 'https:') throw new Error('仅支持 https 公开网页');
  if (u.username || u.password) throw new Error('链接不能包含账号密码');
  if (u.port && u.port !== '443') throw new Error('不支持非标准端口');
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || host.startsWith('[') || host.includes(':') || /^[\d.]+$/.test(host) || /^0x/i.test(host)) throw new Error('不支持IP地址链接，请使用公开域名');
  if (!host.includes('.') || BLOCKED_HOSTS.includes(host) || BLOCKED_SUFFIXES.some(s => host.endsWith(s))) throw new Error('不允许访问本地或内部网络地址');
  return u;
}
