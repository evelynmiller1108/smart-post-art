import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { BRANDS, getBrand, categoryAfterAccountChange } from "@/lib/brands";
import { parseKeywords, type StylePref } from "@/lib/prompt-builder";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI自媒体封面生成器" },
      { name: "description", content: "为AI自媒体账号一键生成3:4竖版封面图，支持账号规范、关键词与参考图。" },
      { property: "og:title", content: "AI自媒体封面生成器" },
      { property: "og:description", content: "为AI自媒体账号一键生成3:4竖版封面图。" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const ACCEPT = ["image/png", "image/jpeg", "image/webp"];
type Upload = { id: string; name: string; dataUrl: string };
type UploadKey = "person" | "logo" | "product" | "kv";
const UPLOADS: { key: UploadKey; label: string; multiple: boolean }[] = [
  { key: "person", label: "人物图片", multiple: false },
  { key: "logo", label: "官方Logo", multiple: true },
  { key: "product", label: "产品图 / 展会现场图", multiple: true },
  { key: "kv", label: "KV / 背景参考图", multiple: true },
];

type Config = { configured: boolean; baseUrl: string; model: string; supportsEdits: boolean };

const readFile = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(f);
  });

function Index() {
  const [config, setConfig] = useState<Config | null>(null);
  const [account, setAccount] = useState("");
  const [category, setCategory] = useState("");
  const [title, setTitle] = useState("");
  const [keywords, setKeywords] = useState("");
  const [style, setStyle] = useState<StylePref>("auto");
  const [extra, setExtra] = useState("");
  const [uploads, setUploads] = useState<Record<UploadKey, Upload[]>>({ person: [], logo: [], product: [], kv: [] });
  const [uploadError, setUploadError] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [apiError, setApiError] = useState("");
  const [result, setResult] = useState<{ image: string; size: string; usedReferences: boolean } | null>(null);

  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then(setConfig).catch(() => setConfig(null));
  }, []);

  useEffect(() => {
    if (!loading) return;
    setProgress(5);
    const t = setInterval(() => setProgress((p) => (p < 92 ? p + (95 - p) * 0.04 : p)), 400);
    return () => clearInterval(t);
  }, [loading]);

  const brand = getBrand(account);
  const totalUploads = Object.values(uploads).flat().length;

  async function addFiles(key: UploadKey, files: FileList | File[], multiple: boolean) {
    setUploadError("");
    const list = Array.from(files);
    const bad = list.filter((f) => !ACCEPT.includes(f.type));
    if (bad.length) setUploadError(`不支持的文件格式：${bad.map((f) => f.name).join("、")}（仅支持 PNG/JPG/JPEG/WEBP）`);
    const ok = list.filter((f) => ACCEPT.includes(f.type) && f.size <= 8 * 1024 * 1024);
    if (list.some((f) => f.size > 8 * 1024 * 1024)) setUploadError("单张图片不能超过 8MB");
    const items = await Promise.all(ok.map(async (f) => ({ id: crypto.randomUUID(), name: f.name, dataUrl: await readFile(f) })));
    setUploads((u) => ({ ...u, [key]: multiple ? [...u[key], ...items] : items.slice(0, 1) }));
  }

  function validate() {
    const e: Record<string, string> = {};
    if (!account) e["account"] = "请选择账号";
    if (!category) e["category"] = "请选择分类";
    if (!title.trim()) e["title"] = "请填写封面标题";
    if (parseKeywords(keywords).length === 0) e["keywords"] = "请至少填写一个关键词，用逗号分隔";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function generate() {
    setApiError("");
    if (!validate()) return;
    if (!config?.configured) {
      setApiError("尚未配置 IMAGE_API_KEY，无法调用生成服务。请按页面上方说明完成配置。");
      return;
    }
    setLoading(true);
    try {
      const images = config.supportsEdits
        ? UPLOADS.flatMap((u) => uploads[u.key].map((x) => ({ kind: u.label, dataUrl: x.dataUrl, name: x.name })))
        : [];
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account, category, title, keywords, style, extra, images }),
      });
      const j = await res.json().catch(() => ({ error: `服务器返回异常（${res.status}）` }));
      if (!res.ok || !j.image) throw new Error(j.error || "生成失败");
      setProgress(100);
      setResult(j);
    } catch (e) {
      setApiError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function download() {
    if (!result) return;
    const img = new Image();
    img.src = result.image;
    await img.decode();
    const W = 1086, H = 1448;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    // 等比裁切填充 3:4
    const s = Math.max(W / img.width, H / img.height);
    const w = img.width * s, h = img.height * s;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    const a = document.createElement("a");
    a.href = c.toDataURL("image/png");
    a.download = `${title.trim() || "封面"}-1086x1448.png`;
    a.click();
  }

  const field = "w-full rounded-lg border border-input bg-card px-3.5 py-2.5 text-sm outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/10";

  return (
    <div className="min-h-screen">
      <header className="border-b bg-card/70 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="grid h-9 w-9 place-items-center rounded-xl bg-primary font-bold text-primary-foreground shadow-glow">封</div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">AI自媒体封面生成器</h1>
              <p className="text-xs text-muted-foreground">按账号规范生成 3:4 竖版封面</p>
            </div>
          </div>
          {config && (
            <span className={`rounded-full px-3 py-1 text-xs font-medium ${config.configured ? "bg-accent text-accent-foreground" : "bg-warning text-warning-foreground"}`}>
              {config.configured ? `已连接 · ${config.model}` : "未配置接口密钥"}
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8">
        {config && !config.configured && (
          <div className="mb-6 rounded-xl border border-warning-foreground/20 bg-warning p-5 text-sm text-warning-foreground">
            <p className="font-semibold">需要配置图像接口才能生成</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>打开 项目设置 → Secrets（密钥）。</li>
              <li>添加密钥 <code className="font-mono font-semibold">IMAGE_API_KEY</code>，值为你的服务商 API Key。</li>
              <li>可选：<code className="font-mono">IMAGE_API_BASE_URL</code>（默认 https://mee3.ai/v1）、<code className="font-mono">IMAGE_API_MODEL</code>（默认 gpt-image-2.5-flare）、<code className="font-mono">IMAGE_API_SUPPORTS_EDITS=true</code>（仅当服务商确认支持 images/edits 参考图时开启）。</li>
              <li>保存后刷新本页面。在配置完成前，系统不会调用生成接口。</li>
            </ol>
          </div>
        )}

        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
          <section className="rounded-2xl border bg-card p-7 shadow-card">
            <h2 className="text-base font-semibold">封面配置</h2>
            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <Field label="账号" required error={errors["account"]}>
                <select className={field} value={account} onChange={(e) => { setAccount(e.target.value); setCategory(categoryAfterAccountChange(e.target.value)); }}>
                  <option value="">请选择账号</option>
                  {BRANDS.map((b) => <option key={b.id} value={b.name}>{b.name}</option>)}
                </select>
              </Field>
              <Field label="分类" required error={errors["category"]}>
                <select className={field} value={category} disabled={!brand} onChange={(e) => setCategory(e.target.value)}>
                  <option value="">{brand ? "请选择分类" : "请先选择账号"}</option>
                  {brand?.categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </Field>
            </div>

            {brand && (
              <div className="mt-4 rounded-lg bg-secondary p-4 text-xs text-secondary-foreground">
                <p className="font-semibold">{brand.isStarter ? "初始视觉规则（占位，非原始 Skill 文件）" : "账号视觉规则"}</p>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4">{brand.rules.map((r) => <li key={r}>{r}</li>)}</ul>
              </div>
            )}

            <div className="mt-5 grid gap-5">
              <Field label="封面标题" required error={errors["title"]}>
                <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：实探世界人工智能大会" maxLength={40} />
              </Field>
              <Field label="关键词" required error={errors["keywords"]} hint="多个关键词用逗号分隔">
                <input className={field} value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="大模型，机器人，展会" />
              </Field>
              <Field label="风格偏好">
                <div className="grid grid-cols-3 gap-2">
                  {([["auto", "自动匹配"], ["strict", "严格模板"], ["creative", "创意发挥"]] as const).map(([v, l]) => (
                    <button key={v} type="button" onClick={() => setStyle(v)}
                      className={`rounded-lg border px-3 py-2.5 text-sm font-medium transition ${style === v ? "border-primary bg-accent text-accent-foreground" : "bg-card hover:border-primary/40"}`}>{l}</button>
                  ))}
                </div>
              </Field>

              <div>
                <p className="mb-2 text-sm font-medium">参考素材 <span className="text-xs font-normal text-muted-foreground">PNG / JPG / JPEG / WEBP，单张 ≤ 8MB</span></p>
                {config && !config.supportsEdits && totalUploads > 0 && (
                  <p className="mb-3 rounded-lg bg-warning p-3 text-xs text-warning-foreground">
                    注意：当前接口为纯文生图模式，上传的图片仅在本页收集与预览，<b>不会</b>发送给生成模型。如服务商支持参考图编辑，请设置 IMAGE_API_SUPPORTS_EDITS=true。
                  </p>
                )}
                {uploadError && <p className="mb-3 text-xs text-destructive">{uploadError}</p>}
                <div className="grid gap-3 sm:grid-cols-2">
                  {UPLOADS.map((u) => (
                    <DropZone key={u.key} label={u.label} multiple={u.multiple} items={uploads[u.key]}
                      onFiles={(f) => addFiles(u.key, f, u.multiple)}
                      onRemove={(id) => setUploads((s) => ({ ...s, [u.key]: s[u.key].filter((x) => x.id !== id) }))} />
                  ))}
                </div>
              </div>

              <Field label="额外要求">
                <textarea className={`${field} min-h-24 resize-y`} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="例如：主色调偏冷，人物放在右下角" />
              </Field>

              <button type="button" onClick={generate} disabled={loading}
                className="w-full rounded-xl bg-primary px-5 py-3.5 text-sm font-semibold text-primary-foreground shadow-glow transition hover:brightness-110 disabled:opacity-60">
                {loading ? "正在生成中…" : "生成封面"}
              </button>
            </div>
          </section>

          <section className="lg:sticky lg:top-6 lg:self-start">
            <div className="rounded-2xl border bg-card p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold">封面预览</h2>
                <span className="text-xs text-muted-foreground">3:4 · 导出 1086×1448</span>
              </div>
              <div className="relative aspect-[3/4] overflow-hidden rounded-xl border bg-muted bg-grid">
                {result && !loading && <img src={result.image} alt={title} className="h-full w-full object-cover" />}
                {loading && (
                  <div className="absolute inset-0 grid place-items-center p-8">
                    <div className="w-full max-w-xs text-center">
                      <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-accent border-t-primary" />
                      <p className="mt-4 text-sm font-medium">AI 正在绘制封面…</p>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-accent">
                        <div className="h-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                      </div>
                      <p className="mt-2 text-xs text-muted-foreground">通常需要 20–60 秒</p>
                    </div>
                  </div>
                )}
                {!result && !loading && (
                  <div className="absolute inset-0 grid place-items-center p-8 text-center">
                    <div>
                      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-card text-2xl text-primary shadow-card">✦</div>
                      <p className="mt-4 text-sm font-medium">还没有封面</p>
                      <p className="mt-1 text-xs text-muted-foreground">填写左侧信息后点击“生成封面”</p>
                    </div>
                  </div>
                )}
              </div>
              {apiError && <p className="mt-4 rounded-lg bg-destructive/10 p-3 text-sm text-destructive">生成失败：{apiError}</p>}
              {result && !loading && (
                <>
                  <p className="mt-3 text-xs text-muted-foreground">
                    生成尺寸 {result.size} · {result.usedReferences ? "已使用参考图" : "纯文生图（未使用参考图）"}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button onClick={download} className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground">下载 PNG</button>
                    <button onClick={generate} className="rounded-xl border px-4 py-3 text-sm font-semibold hover:border-primary">重新生成</button>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

function Field({ label, required, error, hint, children }: { label: string; required?: boolean | undefined; error?: string | undefined; hint?: string | undefined; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">
        {label}{required && <span className="ml-0.5 text-destructive">*</span>}
        {hint && <span className="ml-2 text-xs font-normal text-muted-foreground">{hint}</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-xs text-destructive">{error}</span>}
    </label>
  );
}

function DropZone({ label, multiple, items, onFiles, onRemove }: { label: string; multiple: boolean; items: Upload[]; onFiles: (f: FileList) => void; onRemove: (id: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
      className={`rounded-xl border border-dashed p-3 transition ${over ? "border-primary bg-accent" : "bg-muted/50"}`}
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium">{label}{multiple ? "（可多张）" : ""}</span>
        <button type="button" onClick={() => ref.current?.click()} className="text-xs font-medium text-primary">选择文件</button>
      </div>
      <input ref={ref} type="file" hidden multiple={multiple} accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        onChange={(e) => { if (e.target.files) onFiles(e.target.files); e.target.value = ""; }} />
      {items.length === 0 ? (
        <p className="mt-3 py-3 text-center text-xs text-muted-foreground">拖拽图片到此处</p>
      ) : (
        <div className="mt-2 flex flex-wrap gap-2">
          {items.map((it) => (
            <div key={it.id} className="group relative h-14 w-14 overflow-hidden rounded-lg border bg-card">
              <img src={it.dataUrl} alt={it.name} className="h-full w-full object-cover" />
              <button type="button" onClick={() => onRemove(it.id)} aria-label="移除"
                className="absolute right-0.5 top-0.5 grid h-5 w-5 place-items-center rounded-full bg-foreground/70 text-[10px] text-background">✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
