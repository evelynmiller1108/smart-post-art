import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { getPublicBrand } from "@/lib/brands/public";
import { accountOptions, emptySettings, loadSettings, storeSettings, type AccountSettings } from "@/lib/custom-accounts";
import { AccountForm, AccountManagePanel, type ManagerMode } from "@/components/account-manager";
import { SiteHeader } from "@/components/site-header";
import { moduleHead } from "@/lib/site";
import { Button } from "@/components/ui/button";
import { parseKeywords, type StylePref } from "@/lib/keywords";
import { composeCover } from "@/lib/compose-cover";

export const Route = createFileRoute("/")({
  head: () => moduleHead('AI封面生成器', '为AI自媒体账号一键生成3:4竖版封面图，支持内置账号规范、自定义账号与分类、关键词与参考图。'),
  component: Index,
});

const ACCEPT = ["image/png", "image/jpeg", "image/webp"];
type Upload = { id: string; name: string; dataUrl: string };
type UploadKey = "person" | "logo" | "product" | "kv";
const UPLOADS: { key: UploadKey; label: string; multiple: boolean; hint: string }[] = [
  { key: "person", label: "人物图片", multiple: false, hint: "本次出图的人物参考" },
  { key: "logo", label: "官方Logo", multiple: true, hint: "账号官方标识" },
  { key: "product", label: "产品图 / 展会现场图", multiple: true, hint: "产品与现场实拍" },
  { key: "kv", label: "KV / 背景参考图", multiple: true, hint: "主视觉与背景氛围" },
];

const TITLE_IDEAS = ["实探世界人工智能大会", "AI硬件新品首发", "大模型一年走到哪了"];
const KEYWORD_IDEAS = ["大模型，机器人，展会", "AI硬件，供应链，量产", "AI应用，创业，融资"];
const EXTRA_IDEAS = ["主色调偏冷，人物放在右下角", "留白多一些，标题放在上方", "画面更纪实，不要科幻感"];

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
  const [settings, setSettings] = useState<AccountSettings>(emptySettings);
  const [mode, setMode] = useState<ManagerMode>(null);
  const [manage, setManage] = useState(false);
  const [storeError, setStoreError] = useState("");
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
    const loaded = loadSettings(); setSettings(loaded);
    try {
      const raw = sessionStorage.getItem('smart-post-art:script-cover');
      if (!raw) return;
      sessionStorage.removeItem('smart-post-art:script-cover');
      const data: unknown = JSON.parse(raw);
      if (!data || typeof data !== 'object') return;
      const item = data as Record<string, unknown>;
      const selected = accountOptions(loaded).find(a => a.name === item['account']);
      if (!selected) return;
      setAccount(selected.name);
      setCategory(typeof item['category'] === 'string' && selected.categories.includes(item['category']) ? item['category'] : '');
      if (typeof item['title'] === 'string') setTitle(item['title'].slice(0, 40));
      if (typeof item['keywords'] === 'string') setKeywords(item['keywords'].slice(0, 1000));
    } catch { /* 无效跨页数据不影响封面 */ }
  }, []);
  function updateSettings(next: AccountSettings) {
    setSettings(next);
    setStoreError(storeSettings(next) ? "" : "浏览器存储不可用，本次修改刷新后不会保留");
  }
  function select(a: string, c: string) { setAccount(a); setCategory(c); }

  useEffect(() => {
    fetch("/api/config").then((r) => r.json()).then(setConfig).catch(() => setConfig(null));
  }, []);

  useEffect(() => {
    if (!loading) return;
    setProgress(5);
    const t = setInterval(() => setProgress((p) => (p < 92 ? p + (95 - p) * 0.04 : p)), 400);
    return () => clearInterval(t);
  }, [loading]);

  const brand = getPublicBrand(account);
  const option = accountOptions(settings).find((o) => o.name === account);
  const custom = settings.accounts.find((a) => a.name === account);
  const totalUploads = Object.values(uploads).flat().length;
  const stage = progress < 25 ? "正在准备账号规范" : progress < 65 ? "AI 正在绘制画面" : progress < 90 ? "正在细化文字与版式" : "正在收尾合成";
  const titleIdeas = category ? [`${category} 现场实录`, ...TITLE_IDEAS] : TITLE_IDEAS;

  function clearError(k: string) {
    setErrors((e) => (e[k] ? { ...e, [k]: "" } : e));
  }

  function pickTitle(v: string) {
    setTitle(v);
    clearError("title");
  }

  function pickKeywords(v: string) {
    const cur = parseKeywords(keywords);
    const add = parseKeywords(v).filter((k) => !cur.includes(k));
    setKeywords([...cur, ...add].join("，"));
    clearError("keywords");
  }

  function pickExtra(v: string) {
    const cur = extra.trim();
    setExtra(cur ? (cur.includes(v) ? cur : `${cur}；${v}`) : v);
  }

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
        body: JSON.stringify({
          account, category, title, keywords, style, extra, images,
          ...(custom ? { customAccount: { styleDescription: custom.styleDescription } } : {}),
          ...(option?.builtin && !option.presetCategories.includes(category) ? { customCategory: true } : {}),
        }),
      });
      const j = await res.json().catch(() => ({ error: `服务器返回异常（${res.status}）` }));
      if (!res.ok || !j.image) throw new Error(j.error || "生成失败");
      setProgress(100);
      // 只展示合成后的最终图（含官方账号 Logo），不展示中间图
      const finalImage = await composeCover(j.image, brand?.accountLogo);
      setResult({ ...j, image: finalImage });
    } catch (e) {
      setApiError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  async function download() {
    if (!result) return;
    const a = document.createElement("a");
    a.href = result.image;
    a.download = `${title.trim() || "封面"}-1086x1448.png`;
    a.click();
  }

  const field =
    "w-full rounded-xl border border-input bg-card px-3.5 py-2.5 text-sm outline-none transition placeholder:text-muted-foreground focus:border-primary focus:ring-4 focus:ring-primary/12";

  return (
    <div className="min-h-screen bg-dots-soft">
      <SiteHeader active="cover">
          {config && (
            <span
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                config.configured ? "border-primary/25 bg-accent text-accent-foreground" : "border-warning-foreground/25 bg-warning text-warning-foreground"
              }`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {config.configured ? `已连接 · ${config.model}` : "未配置接口密钥"}
            </span>
          )}
      </SiteHeader>

      <main className="mx-auto max-w-[1240px] px-6 pb-12 pt-9">
        <div className="max-w-2xl">
          <h2 className="text-lg font-black text-muted-foreground">AI封面生成器</h2>
          <p className="mt-2 text-3xl font-black leading-tight tracking-tight sm:text-[34px]">
            选账号、填关键词，一条命令出封面
          </p>
          <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
            账号的版式与用色规范已内置在生成流程里，你只需要描述内容。左侧填写配置，右侧实时预览 3:4 竖版成品。
          </p>
        </div>

        {config && !config.configured && (
          <div className="mt-7 rounded-2xl border border-warning-foreground/20 bg-warning p-5 text-sm text-warning-foreground shadow-card">
            <p className="font-display text-[15px] font-extrabold">需要配置图像接口才能生成</p>
            <ol className="mt-3 grid gap-2 list-decimal pl-5 marker:font-semibold">
              <li>打开 项目设置 → Secrets（密钥）。</li>
              <li>添加密钥 <code className="rounded-md bg-card px-1.5 py-0.5 font-mono text-xs font-semibold">IMAGE_API_KEY</code>，值为你的服务商 API Key。</li>
              <li>可选：<code className="rounded-md bg-card px-1.5 py-0.5 font-mono text-xs">IMAGE_API_BASE_URL</code>（默认 https://mee3.ai/v1）、<code className="rounded-md bg-card px-1.5 py-0.5 font-mono text-xs">IMAGE_API_MODEL</code>（默认 gpt-image-2.5-flare）、<code className="rounded-md bg-card px-1.5 py-0.5 font-mono text-xs">IMAGE_API_SUPPORTS_EDITS=true</code>（仅当服务商确认支持参考图时开启）。</li>
              <li>保存后刷新本页面。在配置完成前，系统不会调用生成接口。</li>
            </ol>
          </div>
        )}

        <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
          <section className="rounded-2xl border bg-card p-7 shadow-card">
            <div className="flex items-center gap-3">
              <Step n="01" />
              <div>
                <h3 className="font-display text-base font-extrabold tracking-tight">封面配置</h3>
                <p className="text-xs text-muted-foreground">账号、分类与内容描述</p>
              </div>
            </div>

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <Field label="账号" required error={errors["account"]}>
                <SelectWrap>
                  <select aria-label="账号" className={`${field} appearance-none pr-9`} value={account} onChange={(e) => { select(e.target.value, ""); setMode(null); }}>
                    <option value="">请选择账号</option>
                    {accountOptions(settings).map((b) => <option key={b.id} value={b.name}>{b.name}{b.builtin ? "" : "（自定义）"}</option>)}
                  </select>
                </SelectWrap>
                <div className="mt-1.5 flex flex-wrap gap-x-3 text-xs font-semibold text-primary">
                  <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => { setManage(false); setMode({ kind: "account" }); }}>+ 新增账号</Button>
                  <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => { setMode(null); setManage((m) => !m); }}>管理账号与分类</Button>
                </div>
              </Field>
              <Field label="分类" required error={errors["category"]}>
                <SelectWrap>
                  <select aria-label="分类" className={`${field} appearance-none pr-9 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground`} value={category} disabled={!option} onChange={(e) => setCategory(e.target.value)}>
                    <option value="">{option ? (option.categories.length ? "请选择分类" : "该账号暂无分类，请新增") : "请先选择账号"}</option>
                    {option?.categories.map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </SelectWrap>
                <div className="mt-1.5 text-xs font-semibold text-primary">
                  <Button type="button" variant="link" size="sm" disabled={!option} className="h-auto p-0 text-xs disabled:text-muted-foreground" onClick={() => { setManage(false); setMode({ kind: "category" }); }}>+ 新增分类</Button>
                </div>
              </Field>
            </div>
            {custom && <p className="mt-3 rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">「{custom.name}」是自定义账号，将使用通用封面风格规则{custom.styleDescription ? "并参考你填写的风格说明" : ""}，未接入专属Skill。</p>}
            {storeError && <p role="alert" className="mt-2 text-xs text-destructive">{storeError}</p>}
            {mode && <AccountForm key={`${mode.kind}-${mode.edit ?? "new"}-${account}`} mode={mode} settings={settings} account={account} onChange={updateSettings} onSelect={select} onClose={() => setMode(null)} />}
            {manage && <AccountManagePanel settings={settings} account={account} category={category} onChange={updateSettings} onSelect={select} onEdit={(m, a) => { if (m.kind === "category") select(a, ""); setManage(false); setMode(m); }} onClose={() => setManage(false)} />}

            <div className="mt-8 grid gap-5">
              <div className="flex items-center gap-3">
                <Step n="02" />
                <div>
                  <h3 className="font-display text-base font-extrabold tracking-tight">内容与风格</h3>
                  <p className="text-xs text-muted-foreground">标题、关键词与发挥程度</p>
                </div>
              </div>

              <Field label="封面标题" required error={errors["title"]}
                ideas={{ items: titleIdeas, onPick: pickTitle, hasValue: title.trim() !== "", onClear: () => setTitle("") }}>
                <input className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例如：实探世界人工智能大会" maxLength={40} />
              </Field>
              <Field label="关键词" required error={errors["keywords"]} hint="多个关键词用逗号分隔"
                ideas={{ items: KEYWORD_IDEAS, onPick: pickKeywords, hasValue: keywords.trim() !== "", onClear: () => setKeywords("") }}>
                <input className={field} value={keywords} onChange={(e) => setKeywords(e.target.value)} placeholder="大模型，机器人，展会" />
              </Field>
              <Field label="风格偏好">
                <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-border bg-muted/70 p-1.5">
                  {([["auto", "自动匹配"], ["strict", "严格模板"], ["creative", "创意发挥"]] as const).map(([v, l]) => (
                    <button key={v} type="button" onClick={() => setStyle(v)}
                      className={`rounded-lg px-3 py-2.5 text-sm font-semibold transition ${
                        style === v ? "bg-primary text-primary-foreground shadow-glow" : "text-muted-foreground hover:bg-card hover:text-foreground"
                      }`}>{l}</button>
                  ))}
                </div>
              </Field>
            </div>

            <div className="mt-8 grid gap-5">
              <div className="flex items-center gap-3">
                <Step n="03" />
                <div>
                  <h3 className="font-display text-base font-extrabold tracking-tight">参考素材</h3>
                  <p className="text-xs text-muted-foreground">PNG / JPG / JPEG / WEBP，单张 ≤ 8MB</p>
                </div>
              </div>

              {config && !config.supportsEdits && totalUploads > 0 && (
                <p className="rounded-xl border border-warning-foreground/20 bg-warning p-3.5 text-xs leading-relaxed text-warning-foreground">
                  注意：当前接口为纯文生图模式，上传的图片仅在本页收集与预览，<b>不会</b>发送给生成模型。如服务商支持参考图，请设置 IMAGE_API_SUPPORTS_EDITS=true。
                </p>
              )}
              {uploadError && <p className="text-xs font-medium text-destructive">{uploadError}</p>}
              <div className="grid gap-3 sm:grid-cols-2">
                {UPLOADS.map((u) => (
                  <DropZone key={u.key} label={u.label} hint={u.hint} multiple={u.multiple} items={uploads[u.key]}
                    onFiles={(f) => addFiles(u.key, f, u.multiple)}
                    onRemove={(id) => setUploads((s) => ({ ...s, [u.key]: s[u.key].filter((x) => x.id !== id) }))} />
                ))}
              </div>

              <Field label="额外要求" hint="可选"
                ideas={{ items: EXTRA_IDEAS, onPick: pickExtra, hasValue: extra.trim() !== "", onClear: () => setExtra("") }}>
                <textarea className={`${field} min-h-24 resize-y leading-relaxed`} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="例如：主色调偏冷，人物放在右下角" />
              </Field>

              <div className="pt-1">
                <button type="button" onClick={generate} disabled={loading}
                  className="group flex w-full items-center justify-center gap-2 rounded-xl bg-brand-gradient px-5 py-4 font-display text-[15px] font-extrabold tracking-wide text-primary-foreground shadow-glow transition hover:shadow-lift active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none">
                  {loading ? "正在生成中…" : "生成封面"}
                  {!loading && <IconArrow />}
                </button>
                <p className="mt-2.5 text-center text-xs text-muted-foreground">通常需要 20–60 秒，可留在本页等待</p>
              </div>
            </div>
          </section>

          <section className="lg:sticky lg:top-[88px] lg:self-start">
            <div className="rounded-2xl border bg-card p-5 shadow-card">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Step n="04" />
                  <h3 className="font-display text-base font-extrabold tracking-tight">封面预览</h3>
                </div>
                <span className="rounded-full bg-muted px-2.5 py-1 font-display text-[11px] font-semibold text-muted-foreground">3:4 · 导出 1086×1448</span>
              </div>

              <div className="relative aspect-[3/4] overflow-hidden rounded-xl border bg-muted bg-grid">
                {result && !loading && <img src={result.image} alt={title} className="h-full w-full object-cover" />}
                {loading && (
                  <div className="absolute inset-0 grid place-items-center p-8">
                    <div className="w-full max-w-xs text-center">
                      <div className="mx-auto h-11 w-11 animate-spin rounded-full border-4 border-accent border-t-primary" />
                      <p className="mt-5 font-display text-sm font-extrabold">{stage}</p>
                      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-accent">
                        <div className="h-full bg-brand-gradient transition-all duration-500" style={{ width: `${progress}%` }} />
                      </div>
                      <p className="mt-2 font-display text-xs font-semibold text-muted-foreground">{Math.round(progress)}%</p>
                    </div>
                  </div>
                )}
                {!result && !loading && (
                  <div className="absolute inset-3 grid place-items-center rounded-lg border border-dashed border-border bg-card/70 p-8 text-center">
                    <div>
                      <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent text-primary shadow-card"><IconSpark /></div>
                      <p className="mt-4 font-display text-sm font-extrabold">还没有封面</p>
                      <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">填写左侧信息后点击“生成封面”<br />成品会出现在这里</p>
                    </div>
                  </div>
                )}
              </div>

              {apiError && (
                <p className="mt-4 rounded-xl border border-destructive/25 bg-destructive/10 p-3.5 text-sm leading-relaxed text-destructive">
                  <b className="font-display font-extrabold">生成失败：</b>{apiError}
                </p>
              )}

              {result && !loading && (
                <>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Chip>生成尺寸 {result.size}</Chip>
                    <Chip>{result.usedReferences ? "已使用参考图" : "纯文生图（未使用参考图）"}</Chip>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <button onClick={download}
                      className="flex items-center justify-center gap-2 rounded-xl bg-brand-gradient px-4 py-3 font-display text-sm font-extrabold text-primary-foreground shadow-glow transition hover:shadow-lift active:translate-y-px">
                      <IconDownload />下载 PNG
                    </button>
                    <button onClick={generate}
                      className="flex items-center justify-center gap-2 rounded-xl border border-input bg-card px-4 py-3 font-display text-sm font-extrabold transition hover:border-primary hover:text-primary active:translate-y-px">
                      <IconRefresh />重新生成
                    </button>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>

        <p className="mt-9 border-t border-border/70 pt-5 text-xs text-muted-foreground">
          图片由第三方模型生成，发布前请核对标题文字、人物形象与品牌标识。
        </p>
      </main>
    </div>
  );
}

function Step({ n }: { n: string }) {
  return (
    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-accent font-display text-[11px] font-extrabold text-accent-foreground">
      {n}
    </span>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-border bg-muted px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
      {children}
    </span>
  );
}

function IdeaRow({ items, onPick, hasValue, onClear }: { items: string[]; onPick: (v: string) => void; hasValue: boolean; onClear: () => void }) {
  return (
    <span className="mt-2 flex flex-wrap items-center gap-1.5">
      <span className="text-[11px] font-medium text-muted-foreground">默认提示词</span>
      {items.map((it) => (
        <button key={it} type="button" onClick={() => onPick(it)}
          className="rounded-full border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition hover:border-primary/45 hover:bg-accent hover:text-accent-foreground">
          {it}
        </button>
      ))}
      {hasValue && (
        <button type="button" onClick={onClear} className="ml-1 text-[11px] font-semibold text-primary transition hover:underline">
          清空
        </button>
      )}
    </span>
  );
}

function SelectWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative">
      {children}
      <svg viewBox="0 0 24 24" aria-hidden className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground">
        <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

type Ideas = { items: string[]; onPick: (v: string) => void; hasValue: boolean; onClear: () => void };

function Field({ label, required, error, hint, ideas, children }: { label: string; required?: boolean | undefined; error?: string | undefined; hint?: string | undefined; ideas?: Ideas | undefined; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-semibold">
        {label}{required && <span className="ml-0.5 text-destructive">*</span>}
        {hint && <span className="ml-2 text-xs font-normal text-muted-foreground">{hint}</span>}
      </span>
      {children}
      {ideas && <IdeaRow items={ideas.items} onPick={ideas.onPick} hasValue={ideas.hasValue} onClear={ideas.onClear} />}
      {error && <span className="mt-1.5 block text-xs font-medium text-destructive">{error}</span>}
    </label>
  );
}

function DropZone({ label, hint, multiple, items, onFiles, onRemove }: { label: string; hint: string; multiple: boolean; items: Upload[]; onFiles: (f: FileList) => void; onRemove: (id: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
      className={`rounded-xl border border-dashed p-3.5 transition ${over ? "border-primary bg-accent" : "border-input bg-muted/50 hover:border-primary/50 hover:bg-accent/40"}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <span className="block text-xs font-semibold">{label}{multiple ? "（可多张）" : ""}</span>
          <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{hint}</span>
        </div>
        <button type="button" onClick={() => ref.current?.click()}
          className="shrink-0 rounded-lg border border-primary/25 bg-accent px-2.5 py-1 text-[11px] font-semibold text-accent-foreground transition hover:border-primary">
          选择文件
        </button>
      </div>
      <input ref={ref} type="file" hidden multiple={multiple} accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
        onChange={(e) => { if (e.target.files) onFiles(e.target.files); e.target.value = ""; }} />
      {items.length === 0 ? (
        <p className="mt-3 flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-border/80 py-3.5 text-[11px] text-muted-foreground">
          <IconUpload />拖拽图片到此处
        </p>
      ) : (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {items.map((it) => (
            <div key={it.id} className="group relative h-16 w-16 overflow-hidden rounded-lg border bg-card shadow-card">
              <img src={it.dataUrl} alt={it.name} className="h-full w-full object-cover" />
              <button type="button" onClick={() => onRemove(it.id)} aria-label="移除"
                className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-foreground/75 text-[10px] text-background transition hover:bg-destructive">✕</button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const iconProps = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

function IconArrow() {
  return <svg {...iconProps} className="h-4 w-4 transition-transform group-hover:translate-x-0.5"><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
}
function IconDownload() {
  return <svg {...iconProps} className="h-4 w-4"><path d="M12 4v11m0 0 4-4m-4 4-4-4M5 19h14" /></svg>;
}
function IconRefresh() {
  return <svg {...iconProps} className="h-4 w-4"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4" /></svg>;
}
function IconUpload() {
  return <svg {...iconProps} className="h-3.5 w-3.5"><path d="M12 16V5m0 0L8 9m4-4 4 4M5 19h14" /></svg>;
}
function IconSpark() {
  return <svg viewBox="0 0 24 24" className="h-6 w-6" fill="currentColor" aria-hidden><path d="M12 2l2.2 6.2L20 10l-5.8 1.8L12 18l-2.2-6.2L4 10l5.8-1.8L12 2z" /></svg>;
}
