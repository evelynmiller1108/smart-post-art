import { describe, expect, it } from 'vitest';
import { appendReference, parseUrlList } from '@/lib/script/references';
import { assertPublicUrl, isPrivateIp } from '@/lib/script/url-guard';
import { extractHtml } from '@/lib/script/reference.server';

describe('参考资料合并', () => {
  it('追加时带来源标注并保留原文本', () => {
    const r = appendReference('手打内容', '从网页「A」提取', '正文');
    expect(r).toBe('手打内容\n\n【来源：从网页「A」提取｜仍需人工核对】\n正文');
  });
  it('合计超过40000字拒绝追加', () => {
    expect(() => appendReference('x'.repeat(39990), 'src', 'y'.repeat(20))).toThrow(/40000/);
  });
  it('空提取结果不能标记为已追加', () => { expect(() => appendReference('', 's', '  ')).toThrow(); });
  it('链接解析只接受 https', () => {
    expect(parseUrlList('https://a.com/x\nhttp://b.com ftp')).toEqual({ urls: ['https://a.com/x'], invalid: ['http://b.com', 'ftp'] });
  });
});

describe('网页链接安全检查', () => {
  it.each(['https://localhost/', 'https://127.0.0.1/', 'https://169.254.169.254/latest', 'https://[::1]/', 'https://10.0.0.1', 'https://metadata.google.internal/', 'https://intranet/', 'https://foo.local', 'http://example.com', 'https://a.com:8443/', 'https://2130706433/', 'https://u:p@a.com/'])('拒绝 %s', url => {
    expect(() => assertPublicUrl(url)).toThrow();
  });
  it('允许公开 https 域名', () => { expect(assertPublicUrl('https://news.lenovo.com/a').hostname).toBe('news.lenovo.com'); });
  it('识别私有解析地址', () => {
    for (const ip of ['10.1.2.3', '172.20.0.1', '192.168.1.1', '100.64.0.1', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1']) expect(isPrivateIp(ip)).toBe(true);
    expect(isPrivateIp('93.184.216.34')).toBe(false);
  });
});

describe('网页正文提取', () => {
  it('去掉脚本/导航，保留标题和正文', () => {
    const r = extractHtml('<html><head><title>发布会 &amp; 新品</title><script>evil()</script></head><body><nav>菜单</nav><article><p>第一段&nbsp;正文</p><p>第二段</p></article><footer>版权</footer></body></html>');
    expect(r.title).toBe('发布会 & 新品');
    expect(r.text).toBe('第一段 正文\n第二段');
  });
});
