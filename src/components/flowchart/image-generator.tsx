import { useRef, useState } from 'react';
import { Download, ImageIcon, LoaderCircle, RotateCcw, WandSparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { IMAGE_STYLE_OPTIONS as STYLE_OPTIONS, type Direction, type FlowStyle } from '@/lib/flowchart/model';
import { prepareJpg } from '@/lib/flowchart/jpg';
import { deliverFile } from '@/lib/flowchart/export';

export function ImageFlowGenerator() {
  const [text, setText] = useState('客户提交订单后，先检查库存。如果库存充足，财务确认付款，同时仓库准备商品；两项都完成后安排发货。如果库存不足，通知采购补货，补货完成后返回库存检查。客户确认收货后，订单结束。');
  const [style, setStyle] = useState<FlowStyle>('business');
  const [direction, setDirection] = useState<Direction>('auto');
  const [image, setImage] = useState('');
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ style: FlowStyle; direction: Direction; size: string } | null>(null);
  const busy = useRef(false);
  async function generate() {
    if (busy.current) return;
    if (!text.trim()) { setError('请先填写流程内容。'); return; }
    busy.current = true; setLoading(true); setError('');
    const settings = { text, style, direction };
    try {
      const response = await fetch('/api/public/flowchart-image', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings) });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || `图片生成失败（${response.status}），请稍后重新生成。`);
      if (typeof data?.image !== 'string' || !data.image.startsWith('data:image/')) throw new Error('图片服务未返回有效图片，请重新生成。');
      const check = new Image(); check.src = data.image;
      try { await check.decode(); } catch { throw new Error('图片服务返回的图片无法读取，请重新生成。'); }
      setImage(data.image); setResult({ style: settings.style, direction: settings.direction, size: data.size });
    } catch (e) { setError(e instanceof Error ? e.message : '生成失败，请重试。'); }
    finally { busy.current = false; setLoading(false); }
  }
  async function download() {
    setDownloading(true); setError('');
    try { await deliverFile(await prepareJpg(image), 'GPT流程图.jpg'); }
    catch (e) { setError(e instanceof Error ? e.message : 'JPG 下载失败。'); }
    finally { setDownloading(false); }
  }
  const field = 'w-full rounded-md border border-input bg-card px-3 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15';
  return <div className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[350px_minmax(0,1fr)]">
    <aside className="min-w-0 space-y-5 border-t border-border pt-5">
      <div><label htmlFor="gpt-flow-input" className="mb-3 block text-sm font-bold">流程内容</label><textarea id="gpt-flow-input" aria-label="完整流程段落" className={`${field} min-h-[280px] resize-y leading-7`} placeholder="粘贴完整中文流程段落…" value={text} maxLength={12000} onChange={e => { setText(e.target.value); setError(''); }} /><p className="mt-2 text-right text-xs text-muted-foreground">{text.length} / 12,000</p></div>
      <div><p className="mb-2 text-sm font-bold">布局方向</p><div className="grid grid-cols-3 gap-1">{([['auto', '自动'], ['LR', '横向'], ['TB', '纵向']] as const).map(([id, name]) => <Button key={id} size="sm" variant={direction === id ? 'secondary' : 'outline'} aria-pressed={direction === id} onClick={() => setDirection(id)}>{name}</Button>)}</div></div>
      <div><p className="mb-2 text-sm font-bold">视觉风格</p><div className="grid grid-cols-2 gap-2">{STYLE_OPTIONS.map(o => <Button key={o.id} size="sm" className="justify-start" variant={style === o.id ? 'secondary' : 'outline'} aria-pressed={style === o.id} onClick={() => setStyle(o.id)}><span className={`flow-swatch flow-swatch-${o.id}`} />{o.name}</Button>)}</div></div>
      <Button className="h-11 w-full" disabled={loading} onClick={() => void generate()}>{loading ? <LoaderCircle className="animate-spin" /> : <WandSparkles />}{loading ? '正在生成…' : 'AI生成流程图'}</Button>
      {error && <p role="alert" className="rounded-md border border-destructive/25 bg-destructive/5 p-3 text-sm leading-6 text-destructive">{error}</p>}
    </aside>
    <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card" aria-label="GPT流程图预览">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3"><h2 className="text-sm font-bold">图片预览</h2><div className="flex gap-2"><Button size="sm" variant="outline" disabled={!image || loading || downloading} onClick={() => void download()}><Download />{downloading ? '准备中…' : '下载 JPG'}</Button><Button size="sm" variant="outline" disabled={!image || loading} onClick={() => void generate()}><RotateCcw />重新生成</Button></div></div>
      <div className="relative flex min-h-[480px] items-center justify-center bg-muted/30 p-4 lg:min-h-[620px]" aria-busy={loading}>
        {image ? <img src={image} alt="GPT生成的标准流程图" className="max-h-[760px] w-full object-contain" /> : <div className="flex flex-col items-center gap-4 text-center"><ImageIcon size={40} className="text-primary" /><h3 className="text-lg font-bold">GPT直出流程图</h3><p className="text-sm text-muted-foreground">等待生成图片</p></div>}
        {loading && <div role="status" className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-card/90 p-5 text-center"><LoaderCircle size={32} className="animate-spin text-primary" /><p className="text-sm font-semibold">正在绘制流程图，请稍候…</p></div>}
      </div>
      <div className="flex flex-wrap justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground"><span>{loading ? '生成中' : error ? image ? '本次生成失败 · 已保留上次图片' : '生成未完成' : image ? '生成完成' : '等待生成'}</span>{result && <span>{STYLE_OPTIONS.find(o => o.id === result.style)?.name} · {result.direction === 'LR' ? '横向' : result.direction === 'TB' ? '纵向' : '自动'} · {result.size}</span>}</div>
    </section>
  </div>;
}