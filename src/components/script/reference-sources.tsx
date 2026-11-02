import { useEffect, useState } from 'react';
import { FileText, Image as ImageIcon, Link2, Loader2, Type, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { extractText } from '@/lib/script/files';
import { extractReferenceUrls, imageToDataUrl, recognizeReferenceImage } from '@/lib/script/client';
import { appendReference, MAX_IMAGES, MAX_REFERENCES, MAX_URLS, parseUrlList, validateReferenceImage } from '@/lib/script/references';
import { fieldClass } from './fields';

type Pending = { id: string; source: string; text: string };
type Img = { id: string; file: File; preview: string; status: 'idle' | 'busy' | 'done' | 'error'; error: string };
const tabs = [['text', '贴文本', Type], ['url', '贴链接', Link2], ['image', '传图片', ImageIcon], ['file', '传文档', FileText]] as const;
export const REFERENCE_PLACEHOLDER = '粘贴官方公告、产品参数、采访记录等文字；或在下方贴网页链接并提取；也可以上传图片/文档自动识别';

/** Multi-source reference input. Only plain text (with source labels) is ever written into `value`. */
export function ReferenceSources({ value, onChange, signed, disabled, notify }: { value: string; onChange: (v: string) => void; signed: boolean; disabled: boolean; notify: (m: string) => void }) {
  const [tab, setTab] = useState<(typeof tabs)[number][0]>('text');
  const [urls, setUrls] = useState(''); const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]); const [failures, setFailures] = useState<string[]>([]);
  const [images, setImages] = useState<Img[]>([]);
  useEffect(() => () => images.forEach(i => URL.revokeObjectURL(i.preview)), []); // eslint-disable-line react-hooks/exhaustive-deps
  const add = (p: Pending) => setPending(list => [...list, p]);
  function commit(p: Pending) {
    try { onChange(appendReference(value, p.source, p.text)); setPending(l => l.filter(x => x.id !== p.id)); notify(`已追加：${p.source}`); }
    catch (e) { notify(e instanceof Error ? e.message : '追加失败'); }
  }
  async function fetchUrls() {
    const { urls: list, invalid } = parseUrlList(urls); setFailures(invalid.map(u => `${u}：仅支持 https 网页链接`));
    if (!list.length) return; if (list.length > MAX_URLS) { notify(`一次最多${MAX_URLS}个链接`); return; }
    setBusy(true);
    try {
      const { results } = await extractReferenceUrls(list);
      results.filter(r => r.ok).forEach(r => add({ id: crypto.randomUUID(), source: `从网页「${r.title || new URL(r.url).hostname}」${r.url} 提取${r.truncated ? '（已截取前15000字）' : ''}`, text: r.text }));
      setFailures(f => [...f, ...results.filter(r => !r.ok).map(r => `${r.url}：未能读取，请粘贴正文（${r.error}）`)]);
    } catch (e) { setFailures(f => [...f, e instanceof Error ? e.message : '网页提取失败']); } finally { setBusy(false); }
  }
  function pickImages(files: FileList | null) {
    const list = [...(files ?? [])]; const errs: string[] = []; const ok: Img[] = [];
    for (const f of list) { try { validateReferenceImage(f); ok.push({ id: crypto.randomUUID(), file: f, preview: URL.createObjectURL(f), status: 'idle', error: '' }); } catch (e) { errs.push((e as Error).message); } }
    setImages(cur => { const room = MAX_IMAGES - cur.length; if (ok.length > room) { errs.push(`最多${MAX_IMAGES}张，已忽略多出的${ok.length - room}张`); ok.splice(room).forEach(i => URL.revokeObjectURL(i.preview)); } return [...cur, ...ok]; });
    if (errs.length) notify(errs.join('；'));
  }
  const setImg = (id: string, p: Partial<Img>) => setImages(l => l.map(i => i.id === id ? { ...i, ...p } : i));
  async function recognize(img: Img) {
    setImg(img.id, { status: 'busy', error: '' });
    try { const r = await recognizeReferenceImage(img.file.name, await imageToDataUrl(img.file)); add({ id: crypto.randomUUID(), source: `从图片「${img.file.name}」AI识别（${r.model}）`, text: r.text }); setImg(img.id, { status: 'done' }); }
    catch (e) { setImg(img.id, { status: 'error', error: e instanceof Error ? e.message : '识别失败' }); }
  }
  function removeImg(id: string) { setImages(l => { l.find(i => i.id === id) && URL.revokeObjectURL(l.find(i => i.id === id)!.preview); return l.filter(i => i.id !== id); }); }
  const locked = !signed && (tab === 'url' || tab === 'image');
  return <div className="grid gap-2 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold">参考资料</span><span className="text-xs text-muted-foreground">{value.length} / {MAX_REFERENCES} 字</span></div>
    <div role="tablist" aria-label="参考资料来源" className="flex flex-wrap gap-1">{tabs.map(([k, label, Icon]) => <Button key={k} type="button" role="tab" aria-selected={tab === k} size="sm" variant={tab === k ? 'secondary' : 'ghost'} onClick={() => setTab(k)}><Icon />{label}</Button>)}</div>
    {tab === 'url' && <div className="grid gap-2 rounded-md border border-border bg-muted/40 p-3">
      <textarea aria-label="参考网页链接" className={`${fieldClass} min-h-16 placeholder:text-muted-foreground/60`} placeholder={`每行一个 https 公开网页链接，最多${MAX_URLS}个`} value={urls} onChange={e => setUrls(e.target.value)} maxLength={6000} />
      <div className="flex flex-wrap items-center gap-2"><Button type="button" size="sm" disabled={busy || disabled || !signed || !urls.trim()} onClick={fetchUrls}>{busy ? <Loader2 className="animate-spin" /> : <Link2 />}{busy ? '正在读取…' : '提取网页内容'}</Button><span className="text-xs text-muted-foreground">服务端只读取公开网页，计入每小时生成额度</span></div>
    </div>}
    {tab === 'image' && <div className="grid gap-2 rounded-md border border-border bg-muted/40 p-3">
      <label className="flex cursor-pointer items-center gap-2"><Button type="button" size="sm" variant="outline" asChild><span><ImageIcon />选择图片</span></Button><span className="text-xs text-muted-foreground">JPG/PNG/WEBP，单张≤5MB，最多{MAX_IMAGES}张</span><input aria-label="参考图片" type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={disabled || !signed} onChange={e => { pickImages(e.target.files); e.target.value = ''; }} /></label>
      <p className="text-xs text-muted-foreground">点「识别并添加」才会把该图片发送给已配置的第三方识图模型，不在服务器保存；每张计入一次额度。</p>
      {images.map(img => <div key={img.id} className="flex items-center gap-3 rounded-md bg-card p-2">
        <img src={img.preview} alt={img.file.name} className="h-14 w-14 shrink-0 rounded object-cover" />
        <div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{img.file.name}</p><p className={`text-xs ${img.status === 'error' ? 'text-destructive' : 'text-muted-foreground'}`}>{img.status === 'busy' ? '识别中…' : img.status === 'done' ? '已识别，请在下方核对' : img.status === 'error' ? img.error : '待识别'}</p></div>
        <Button type="button" size="sm" variant="secondary" disabled={img.status === 'busy' || disabled} onClick={() => recognize(img)}>{img.status === 'busy' ? <Loader2 className="animate-spin" /> : null}{img.status === 'error' || img.status === 'done' ? '重新识别' : '识别并添加'}</Button>
        <Button type="button" size="icon" variant="ghost" aria-label={`移除${img.file.name}`} onClick={() => removeImg(img.id)}><X /></Button>
      </div>)}
    </div>}
    {tab === 'file' && <div className="rounded-md border border-border bg-muted/40 p-3"><input aria-label="脚本资料文件" type="file" accept=".pdf,.docx,.txt" className={fieldClass} disabled={busy || disabled} onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); try { add({ id: crypto.randomUUID(), source: `从文件「${f.name}」解析`, text: await extractText(f) }); notify(`${f.name} 已实际解析，请核对后追加`); } catch (err) { notify(err instanceof Error ? err.message : '文件无法解析'); } finally { setBusy(false); } }} /><p className="mt-1 text-xs text-muted-foreground">PDF / DOCX / TXT，单文件≤8MB；扫描版PDF请改用「传图片」</p></div>}
    {locked && <p className="text-xs text-muted-foreground">登录后可提取网页与识别图片</p>}
    {failures.map((f, i) => <p key={i} role="alert" className="border-l-2 border-destructive bg-destructive/5 px-3 py-2 text-xs text-destructive">{f}</p>)}
    {pending.map(p => <div key={p.id} className="grid gap-2 rounded-md border border-primary/40 bg-card p-3">
      <p className="text-xs font-semibold text-primary">{p.source}，仍需人工核对（可直接修改）</p>
      <textarea aria-label={`待追加：${p.source}`} className={`${fieldClass} min-h-28`} value={p.text} onChange={e => setPending(l => l.map(x => x.id === p.id ? { ...x, text: e.target.value } : x))} />
      <div className="flex gap-2"><Button type="button" size="sm" onClick={() => commit(p)}>追加到参考资料</Button><Button type="button" size="sm" variant="ghost" onClick={() => setPending(l => l.filter(x => x.id !== p.id))}>放弃</Button></div>
    </div>)}
    <textarea aria-label="参考资料" className={`${fieldClass} min-h-32 placeholder:text-muted-foreground/60`} placeholder={REFERENCE_PLACEHOLDER} value={value} onChange={e => onChange(e.target.value)} maxLength={MAX_REFERENCES} />
  </div>;
}
