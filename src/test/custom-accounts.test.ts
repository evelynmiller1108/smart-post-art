import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from "vitest";
import { accountOptions, deleteAccount, deleteCategory, emptySettings, parseSettings, saveAccount, saveCategory, loadSettings, storeSettings } from "@/lib/custom-accounts";
import { buildPrompt } from "@/lib/prompt-builder";
import { Route } from "@/routes/api/generate";

const acc = { id: "custom-a1", name: "我的号", styleDescription: "绿色清新" };

describe("自定义账号与分类", () => {
  it("新增账号后两个内置账号仍在", () => {
    const names = accountOptions(saveAccount(emptySettings(), acc)).map(a => a.name);
    expect(names).toEqual(["PC圈AI探姐", "AI前沿实验室", "我的号"]);
  });
  it("空名称、重名、与内置同名均被拒绝", () => {
    const s = saveAccount(emptySettings(), acc);
    expect(() => saveAccount(s, { ...acc, id: "custom-b", name: "  " })).toThrow("名称不能为空");
    expect(() => saveAccount(s, { ...acc, id: "custom-b" })).toThrow("账号名称已存在");
    expect(() => saveAccount(s, { ...acc, id: "custom-b", name: "AI前沿实验室" })).toThrow("不能与内置账号同名");
  });
  it("内置账号与内置分类不可删除", () => {
    expect(() => deleteAccount(emptySettings(), "pc-tanjie")).toThrow();
    const pcId = "pc-tanjie";
    expect(() => deleteCategory(emptySettings(), pcId, "AI探展")).toThrow("内置分类不可删除");
  });
  it("分类按账号隔离", () => {
    const pcId = "pc-tanjie";
    let s = saveAccount(emptySettings(), acc);
    s = saveCategory(s, pcId, "AI访谈");
    s = saveCategory(s, acc.id, "日常");
    const o = accountOptions(s);
    expect(o[0]?.categories).toContain("AI访谈");
    expect(o[1]?.categories).toEqual(["AI资讯", "AI产品", "AI工具"]);
    expect(o[2]?.categories).toEqual(["日常"]);
    expect(() => saveCategory(s, pcId, "AI探展")).toThrow("该账号下已有同名分类");
    expect(accountOptions(deleteAccount(s, acc.id)).length).toBe(2);
  });
  it("刷新读取：损坏数据不白屏，超过100条不截断", () => {
    expect(parseSettings("{坏数据")).toEqual(emptySettings());
    const accounts = Array.from({ length: 120 }, (_, i) => ({ id: `custom-${i}`, name: `号${i}`, styleDescription: "" }));
    expect(parseSettings(JSON.stringify({ accounts, categories: {} })).accounts.length).toBe(120);
  });
  it("改名保留账号栏目，修改与删除自定义栏目不影响预置栏目", () => {
    let s = saveCategory(saveAccount(emptySettings(), acc), acc.id, "日常");
    s = saveAccount(s, { ...acc, name: "改名后的号" });
    expect(accountOptions(s).find(a => a.id === acc.id)?.categories).toEqual(["日常"]);
    s = saveCategory(s, acc.id, "创作", "日常");
    expect(s.categories[acc.id]).toEqual(["创作"]);
    s = deleteCategory(s, acc.id, "创作");
    expect(s.categories[acc.id]).toEqual([]);
    expect(() => saveCategory(s, "pc-tanjie", "修改预置", "AI探展")).toThrow("内置分类不可修改");
    expect(accountOptions(s).find(a => a.id === "pc-tanjie")?.categories).toEqual(["AI探展", "AI资讯", "AI产品", "AI工具", "AI探店", "AI探厂"]);
  });
  it("栏目空名称与重复名称被拒绝，大小写改名仍只有一条", () => {
    const s = saveCategory(saveAccount(emptySettings(), acc), acc.id, "News");
    expect(() => saveCategory(s, acc.id, "  ")).toThrow("名称不能为空");
    expect(() => saveCategory(s, acc.id, " news ")).toThrow("该账号下已有同名分类");
    expect(saveCategory(s, acc.id, " news ", "News").categories[acc.id]).toEqual(["news"]);
  });
  it("浏览器存储不可用时不抛错、不影响内置账号", () => {
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("disabled"); });
    const set = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("disabled"); });
    try {
      expect(loadSettings()).toEqual(emptySettings());
      expect(accountOptions(loadSettings()).map(a => a.name)).toEqual(["PC圈AI探姐", "AI前沿实验室"]);
      expect(storeSettings(saveAccount(emptySettings(), acc))).toBe(false);
    } finally { get.mockRestore(); set.mockRestore(); }
  });
  it("自定义账号提示词使用通用规则而非专属Skill", () => {
    const p = buildPrompt({ account: "我的号", category: "日常", title: "标题", keywords: "a,b", style: "auto", customAccount: { styleDescription: "绿色清新" } });
    expect(p).toContain("未接入专属Skill");
    expect(p).toContain("绿色清新");
    const pc = buildPrompt({ account: "PC圈AI探姐", category: "AI探展", title: "标题", keywords: "a", style: "auto" });
    const rule = pc.split("\n").find(l => l.startsWith("视觉规范"));
    expect(rule).toBeDefined();
    if (!rule) throw new Error("内置视觉规范缺失");
    expect(p).not.toContain(rule);
  });
});

describe("生成接口兼容自定义账号", () => {
  type Handler = (o: { request: Request }) => Promise<Response>;
  let handler: Handler;
  const post = (body: unknown) => handler({ request: new Request("http://x/api/generate", { method: "POST", body: JSON.stringify(body) }) });
  beforeAll(() => {
    vi.stubEnv("IMAGE_API_KEY", "test-key"); vi.stubEnv("IMAGE_API_BASE_URL", "http://127.0.0.1:9/v1");
    handler = (Route.options as unknown as { server: { handlers: { POST: Handler } } }).server.handlers.POST;
  });
  afterEach(() => vi.unstubAllGlobals());
  afterAll(() => vi.unstubAllEnvs());
  const base = { title: "t", keywords: "a", style: "auto" };
  it("未知账号无自定义标记仍拒绝", async () => {
    expect((await post({ ...base, account: "我的号", category: "日常" })).status).toBe(400);
  });
  it("自定义账号通过校验进入生成调用", async () => {
    expect((await post({ ...base, account: "我的号", category: "日常", customAccount: { styleDescription: "" } })).status).toBe(502);
  });
  it("自定义账号冒用内置名称被拒", async () => {
    expect((await post({ ...base, account: "PC圈AI探姐", category: "AI探展", customAccount: {} })).status).toBe(400);
  });
  it("大小写变化不能冒用内置账号", async () => {
    expect((await post({ ...base, account: "pc圈ai探姐", category: "日常", customAccount: {} })).status).toBe(400);
  });
  it("错误请求类型准确报错而非服务器崩溃", async () => {
    for (const body of [null, 1, [], { ...base, account: "我的号", category: "日常", customAccount: {}, title: 2 }, { ...base, account: "我的号", category: "日常", customAccount: {}, images: [null] }]) {
      expect((await post(body)).status).toBe(400);
    }
  });
  it("内置账号的用户新增分类可生成", async () => {
    expect((await post({ ...base, account: "AI前沿实验室", category: "AI访谈", customCategory: true })).status).toBe(502);
  });
  it("自定义账号真实请求使用其分类、风格和通用规则，响应不外漏规则", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: [{ b64_json: "test-image" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await post({ ...base, account: "我的号", category: "日常", customAccount: { styleDescription: "绿色清新" } });
    expect(response.status).toBe(200);
    const sent = JSON.parse(fetchMock.mock.calls[0]?.[1]?.body ?? "{}");
    expect(sent.prompt).toContain("账号「我的号」");
    expect(sent.prompt).toContain("栏目：日常");
    expect(sent.prompt).toContain("未接入专属Skill");
    expect(sent.prompt).toContain("绿色清新");
    for (const name of ["PC圈AI探姐", "AI前沿实验室"]) {
      const builtin = buildPrompt({ ...base, account: name, category: "AI资讯", style: "auto" }).split("\n").find(l => l.startsWith("视觉规范"));
      if (!builtin) throw new Error("内置视觉规范缺失");
      expect(sent.prompt).not.toContain(builtin);
    }
    expect(await response.json()).toEqual({ image: "data:image/png;base64,test-image", size: "1024x1536", usedReferences: false });
  });
});
