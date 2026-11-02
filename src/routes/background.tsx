import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { moduleHead } from "@/lib/site";
import { Button } from "@/components/ui/button";
import { ACCEPT_IMAGES, MAX_IMAGE_BYTES, MAX_REQUEST_BYTES, UPLOAD_LABELS, UPLOAD_LIMITS, validateCount, validateImage, validateTotalBytes, type UploadKey } from "@/lib/background/uploads";
import { BG_TYPES, DEFAULT_VIDEO, clampVideo, heightFor169, type BgType, type VideoBox } from "@/lib/background/layout";
import { composeBackground, composePreview } from "@/lib/background/compose";

export const Route = createFileRoute("/background")({
  head: () => moduleHead('AI背景图生成器', '上传1至5张官方KV，生成1080×1920连续品牌背景；对照真实发布页与视频静帧人工核验遮挡。'),
  component: BackgroundPage,
});

type Upload = { id: string; name: string; dataUrl: string; bytes: number };
type Key = UploadKey;
type Config = { configured: boolean; supportsEdits: boolean; model: string };
const readFile = (f: File) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.onerror = () => rej(r.error); r.readAsDataURL(f); });
const field = "w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-primary/12";

function BackgroundPage() {
  const [config, setConfig] = useState<Config | null>(null);
  const [type, setType] = useState<BgType>("大会活动");
  const [name, setName] = useState("");
  const [slogan, setSlogan] = useState("");
  const [date, setDate] = useState("");
  const [place, setPlace] = useState("");
  const [extra, setExtra] = useState("");
  const [files, setFiles] = useState<Record<Key, Upload[]>>({ kvs: [], logos: [], assets: [] });
  const filesRef = useRef(files);
  const uploadBusy = useRef(false);
  const [uploading, setUploading] = useState(false);
  function updateFiles(next: Record<Key, Upload[]>) { filesRef.current = next; setFiles(next); }
  function remove(key: Key, id: string) {
    updateFiles({ ...filesRef.current, [key]: filesRef.current[key].filter((x) => x.id !== id) });
    setUploadError("");
  }
  const [video, setVideo] = useState<VideoBox>(DEFAULT_VIDEO);
  const [lock169, setLock169] = useState(true);
  const [guides, setGuides] = useState(true);
  const [tab, setTab] = useState<"final" | "preview">("final");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [result, setResult] = useState<{ image: string; mode: string; srcW: number; srcH: number } | null>(null);
  const [preview, setPreview] = useState("");
  const [reviewFiles, setReviewFiles] = useState<{ screenshot: Upload[]; frame: Upload[] }>({ screenshot: [], frame: [] });
  const [topVerified, setTopVerified] = useState(false);
  const reviewBusy = useRef(false);

  async function addReview(key: "screenshot" | "frame", list: FileList) {
    if (reviewBusy.current) { setUploadError("质检图片正在读取，请稍后再添加"); return; }
    reviewBusy.current = true;
    setUploadError("");
    try {
      if (list.length !== 1) throw new Error("每类质检参考最多1张，请选择一张图片");
      const f = list[0];
      if (!f) return;
      const size = validateImage(new Uint8Array(await f.arrayBuffer()), f.type);
      if (key === "frame" && Math.abs(size.width / size.height - 16 / 9) / (16 / 9) > 0.04) throw new Error("视频静帧应为横向16:9，请重新选择");
      const item = { id: crypto.randomUUID(), name: f.name, dataUrl: await readFile(f), bytes: f.size };
      setReviewFiles((current) => ({ ...current, [key]: [item] }));
      setTopVerified(false);
    } catch (e) { setUploadError((e as Error).message); }
    finally { reviewBusy.current = false; }
  }

  useEffect(() => { fetch("/api/config").then((r) => r.json()).then(setConfig).catch(() => setConfig(null)); }, []);
  useEffect(() => {
    if (!result) { setPreview(""); return; }
    let cancelled = false;
    setPreview("");
    composePreview(result.image, video, guides, reviewFiles.frame[0]?.dataUrl).then((src) => { if (!cancelled) setPreview(src); }).catch((e) => { if (!cancelled) setError((e as Error).message); });
    return () => { cancelled = true; };
  }, [result, video, guides, reviewFiles.frame]);

  async function add(key: Key, list: FileList | File[]) {
    setUploadError("");
    if (uploadBusy.current) { setUploadError("图片正在读取，请稍后再添加"); return; }
    uploadBusy.current = true;
    setUploading(true);
    try {
      const arr = Array.from(list);
      validateCount(key, filesRef.current[key].length + arr.length);
      for (const f of arr) {
        if (!ACCEPT_IMAGES.includes(f.type) || !f.size || f.size > MAX_IMAGE_BYTES) throw new Error(`${f.name}：仅支持 PNG/JPEG/WebP，单张不得超过8MB`);
      }
      validateTotalBytes(Object.values(filesRef.current).flat().reduce((sum, f) => sum + f.bytes, 0) + arr.reduce((sum, f) => sum + f.size, 0));
      const items: Upload[] = [];
      for (const f of arr) {
        validateImage(new Uint8Array(await f.arrayBuffer()), f.type);
        items.push({ id: crypto.randomUUID(), name: f.name, dataUrl: await readFile(f), bytes: f.size });
      }
      updateFiles({ ...filesRef.current, [key]: [...filesRef.current[key], ...items] });
    } catch (e) { setUploadError((e as Error).message); }
    finally { uploadBusy.current = false; setUploading(false); }
  }

  function setVid(k: keyof VideoBox, val: number) {
    setTopVerified(false);
    setVideo((v) => {
      const next = { ...v, [k]: val };
      if (lock169 && k === "w") next.h = heightFor169(val);
      return clampVideo(next);
    });
  }

  async function generate() {
    setError("");
    if (!files.kvs.length) { setError("请上传至少1张官方主KV图（必填）"); return; }
    if (uploadBusy.current) { setError("请等待图片读取完成"); return; }
    if (config && !config.configured) { setError("尚未配置 IMAGE_API_KEY，无法生成。请在 项目设置 → Secrets 中添加。"); return; }
    if (config && !config.supportsEdits) { setError("当前图片服务未开启参考图输入（IMAGE_API_SUPPORTS_EDITS=true），无法根据主KV生成，已停止调用。"); return; }
    setLoading(true);
    try {
      const pick = (x: Upload) => ({ dataUrl: x.dataUrl, name: x.name });
      const body = JSON.stringify({ type, name, slogan, date, place, extra, video, review: { screenshotProvided: reviewFiles.screenshot.length > 0, topVerified }, kvs: files.kvs.map(pick), logos: files.logos.map(pick), assets: files.assets.map(pick) });
      if (new Blob([body]).size > MAX_REQUEST_BYTES) throw new Error("请求过大，请压缩图片或减少数量后重试");
      const res = await fetch("/api/background", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body,
      });
      const j = await res.json().catch(() => ({ error: res.status === 413 ? "请求过大，请压缩图片或减少数量后重试" : `服务器返回异常（${res.status}），请稍后重试` }));
      if (!res.ok || !j.image) throw new Error(j.error || "生成失败");
      setResult(await composeBackground(j.image));
      setTab("final");
    } catch (e) { setError((e as Error).message); } finally { setLoading(false); }
  }

  function save(src: string, suffix: string) {
    const a = document.createElement("a");
    a.href = src; a.download = `${name.trim() || "视频号背景"}-${suffix}.png`; a.click();
  }

  const shown = tab === "final" ? result?.image : preview;

  return (
    <div className="min-h-screen bg-dots-soft">
      <SiteHeader active="bg" />

      <main className="mx-auto max-w-[1240px] px-6 pb-12 pt-9">
        <h2 className="mb-6 text-2xl font-black">AI背景图生成器 <span className="text-sm font-medium text-muted-foreground">微信视频号承载背景 · 1080×1920</span></h2>
        {config && (!config.configured || !config.supportsEdits) && (
          <div className="mb-6 rounded-2xl border border-warning-foreground/20 bg-warning p-5 text-sm text-warning-foreground">
            {!config.configured ? "未配置 IMAGE_API_KEY：请在 项目设置 → Secrets 添加后刷新。" : "当前图片服务未开启参考图输入：需将 IMAGE_API_SUPPORTS_EDITS 设为 true（且服务商支持 /images/edits），否则无法根据主KV生成。"}
          </div>
        )}
        <div className="grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,440px)]">
          <section className="grid gap-5 rounded-2xl border bg-card p-7 shadow-card">
            <Drop label="官方主KV图" required hint="必填1–5张，按上传顺序排列" multiple max={UPLOAD_LIMITS.kvs} items={files.kvs} onAdd={(f) => add("kvs", f)} onRemove={(id) => remove("kvs", id)} />
            <p className="text-xs text-muted-foreground">每张≤8MB，每边≤8192像素且≤3200万像素；全部参考图片合计≤20MB。已上传 {(Object.values(files).flat().reduce((sum, f) => sum + f.bytes, 0) / 1024 / 1024).toFixed(1)}MB / 20MB{uploading ? " · 正在读取…" : ""}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <L label="类型"><select className={field} value={type} onChange={(e) => setType(e.target.value as BgType)}>{BG_TYPES.map((t) => <option key={t}>{t}</option>)}</select></L>
              <L label="大会或产品名称"><input className={field} value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="选填" /></L>
              <L label="主题口号"><input className={field} value={slogan} onChange={(e) => setSlogan(e.target.value)} maxLength={40} placeholder="选填，不填则不生成口号" /></L>
              <L label="日期"><input className={field} value={date} onChange={(e) => setDate(e.target.value)} maxLength={30} placeholder="选填" /></L>
              <L label="地点"><input className={field} value={place} onChange={(e) => setPlace(e.target.value)} maxLength={40} placeholder="选填" /></L>
            </div>
            <Drop label={UPLOAD_LABELS.logos} hint="选填，最多4张，原样使用" multiple max={UPLOAD_LIMITS.logos} items={files.logos} onAdd={(f) => add("logos", f)} onRemove={(id) => remove("logos", id)} />
            <Drop label={UPLOAD_LABELS.assets} hint="选填，最多4张" multiple max={UPLOAD_LIMITS.assets} items={files.assets} onAdd={(f) => add("assets", f)} onRemove={(id) => remove("assets", id)} />
            <div className="grid gap-4 border-t border-border pt-4">
              <h3 className="text-sm font-bold">发布遮挡人工核验（选填）</h3>
              <Drop label="真实发布页截图" hint="最多1张，仅用于本页对照" max={1} items={reviewFiles.screenshot} onAdd={(f) => addReview("screenshot", f)} onRemove={() => { setReviewFiles((v) => ({ ...v, screenshot: [] })); setTopVerified(false); }} />
              <Drop label="16:9视频静帧" hint="最多1张，仅叠加在质检预览" max={1} items={reviewFiles.frame} onAdd={(f) => addReview("frame", f)} onRemove={() => { setReviewFiles((v) => ({ ...v, frame: [] })); setTopVerified(false); }} />
              <p className="text-xs text-muted-foreground">请核对秒数、耳机、地点标签、简介、互动图标与视频本体。无法自动识别UI；上传截图不会自动校准坐标，也不代表安全。质检图片只留在本页，不发给图片模型。</p>
              <label className="flex items-start gap-2 text-xs"><input type="checkbox" className="mt-0.5" disabled={!reviewFiles.screenshot.length} checked={topVerified} onChange={(e) => setTopVerified(e.target.checked)} />我已对照真实发布页，确认顶部有足够空位显示日期地点，且不被视频及平台UI遮挡</label>
              <p role="status" className="text-xs text-muted-foreground">{topVerified ? "日期地点仅允许放已确认的顶部空位；放不下仍省略，不移到底部。" : "未确认顶部安全空位：生成时省略日期地点，即使已填写。"}</p>
              <p className="text-xs text-muted-foreground">内置规则依据已核对的v1.2核心规范实现；未取得完整原始ZIP，附带参考图及模板尚未完整导入。</p>
            </div>
            {uploadError && <p role="alert" className="text-xs font-semibold text-destructive">{uploadError}</p>}
            <L label="额外修改要求"><textarea className={`${field} min-h-20`} value={extra} onChange={(e) => setExtra(e.target.value)} maxLength={400} placeholder="选填，例如：底部光效再弱一些" /></L>
            <details className="rounded-xl border border-border p-4">
              <summary className="cursor-pointer text-sm font-bold">高级选项：视频覆盖位置（像素，基于 1080×1920）</summary>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {(["x", "y", "w", "h"] as const).map((k) => (
                  <L key={k} label={{ x: "左 x", y: "上 y", w: "宽", h: "高" }[k]}>
                    <input type="number" className={field} value={video[k]} disabled={k === "h" && lock169} onChange={(e) => setVid(k, Number(e.target.value))} />
                  </L>
                ))}
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-xs">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={lock169} onChange={(e) => { setLock169(e.target.checked); if (e.target.checked) setVid("w", video.w); }} />锁定 16:9</label>
                <Button type="button" variant="ghost" size="sm" onClick={() => { setVideo(DEFAULT_VIDEO); setTopVerified(false); }}>恢复默认（y704–1312）</Button>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">若有真实视频覆盖截图，请按实际遮挡框填写。</p>
            </details>
            <Button type="button" disabled={loading || uploading} onClick={generate} className="h-auto rounded-xl px-5 py-3 text-sm font-bold shadow-glow">
              {loading ? "正在根据主KV生成…（约 1–2 分钟）" : result ? "重新生成" : "生成背景图"}
            </Button>
            {error && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive">{error}</p>}
          </section>

          <section className="rounded-2xl border bg-card p-5 shadow-card lg:sticky lg:top-24 lg:self-start">
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-muted p-1.5" role="tablist">
              {([["final", "最终背景图"], ["preview", "视频覆盖模拟预览"]] as const).map(([k, l]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={`rounded-lg py-2 text-sm font-semibold ${tab === k ? "bg-card shadow-card" : "text-muted-foreground"}`}>{l}</button>
              ))}
            </div>
            <div className="mx-auto mt-4 aspect-[9/16] w-full max-w-[340px] overflow-hidden rounded-xl border bg-muted">
              {loading ? <div className="grid h-full place-items-center text-sm text-muted-foreground">AI 正在绘制…</div>
                : shown ? <img src={shown} alt={tab === "final" ? "最终背景图" : "视频覆盖模拟预览"} className="h-full w-full object-cover" />
                : <div className="grid h-full place-items-center p-6 text-center text-sm text-muted-foreground">上传主KV并点击生成，结果会显示在这里</div>}
            </div>
            {tab === "preview" && (
              <div className="mt-3 grid gap-2 text-xs text-muted-foreground">
                <label className="flex items-center gap-1.5"><input type="checkbox" checked={guides} onChange={(e) => setGuides(e.target.checked)} />显示安全区参考线</label>
                <p>视频本体与参考线只在此质检图中显示，不进入最终PNG；25%/55%/20%是信息管理参考，不是背景硬分割。默认黑块不等于微信固定尺寸，请按真实截图手动调节。</p>
                <p>需同时对照真实发布页的秒数、耳机、地点标签、简介及互动图标；视频框内无文字不代表发布安全。请人工检查上下视觉连续、无硬切或假舞台，以及中文与主体轮廓。</p>
                {reviewFiles.screenshot[0] && <figure className="mt-2"><figcaption className="mb-2 font-semibold">真实发布页截图 · 人工对照</figcaption><img src={reviewFiles.screenshot[0].dataUrl} alt="真实发布页截图质检参考" className="mx-auto max-h-96 max-w-full object-contain" /></figure>}
              </div>
            )}
            {result && (
              <>
                <p className="mt-3 text-xs text-muted-foreground">原图 {result.srcW}×{result.srcH}，已{result.mode === "cover" ? "等比铺满（轻微裁边）" : "等比缩放并模糊补边（不裁切）"}为 1080×1920。</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button className="h-auto whitespace-normal py-2.5 text-sm font-bold" onClick={() => save(result.image, "1080x1920")}>下载 1080×1920 PNG</Button>
                  <Button variant="outline" className="h-auto py-2.5 text-sm font-bold" disabled={!preview} onClick={() => save(preview, "视频覆盖预览")}>下载预览</Button>
                </div>
              </>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

function L({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="grid gap-1.5 text-sm font-semibold">{label}{children}</label>;
}

function Drop({ label, hint, required, multiple, max, items, onAdd, onRemove }: { label: string; hint: string; required?: boolean; multiple?: boolean; max: number; items: Upload[]; onAdd: (f: FileList) => void; onRemove: (id: string) => void }) {
  const [over, setOver] = useState(false);
  return (
    <div>
      <p className="text-sm font-semibold">{label}{required && <span className="text-destructive"> *</span>} <span className="text-xs font-normal text-muted-foreground">{hint}</span></p>
      <p className="mt-1 text-xs text-muted-foreground" aria-label={`${label}数量`}>已上传 {items.length} / {max} 张</p>
      <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onAdd(e.dataTransfer.files); }}
        className={`mt-1.5 flex cursor-pointer items-center justify-center rounded-xl border-2 border-dashed p-4 text-xs text-muted-foreground transition ${over ? "border-primary bg-accent" : "border-border"}`}>
        点击或拖拽上传（PNG/JPEG/WebP）
        <input type="file" className="sr-only" aria-label={label} accept="image/png,image/jpeg,image/webp" multiple={multiple} onChange={(e) => { if (e.target.files) onAdd(e.target.files); e.target.value = ""; }} />
      </label>
      {items.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {items.map((x) => (
            <div key={x.id} className="relative h-16 w-16 overflow-hidden rounded-lg border">
              <img src={x.dataUrl} alt={x.name} className="h-full w-full object-cover" />
              <Button type="button" variant="ghost" size="icon" aria-label={`删除 ${x.name}`} title={`删除 ${x.name}`} onClick={() => onRemove(x.id)} className="absolute right-0.5 top-0.5 h-5 w-5 rounded-full bg-background/90 text-xs font-bold">×</Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
