import { describe, it, expect, afterEach, vi } from "vitest";
import { Route } from "@/routes/api/background";
import { DEFAULT_VIDEO, clampVideo, fitRect, safeOptionalInfo } from "@/lib/background/layout";
import { buildBackgroundPrompt } from "@/lib/background/skill.server";
import { MAX_IMAGE_BYTES, MAX_REQUEST_BYTES, validateImage, validateTotalBytes } from "@/lib/background/uploads";

type Handler = (o: { request: Request }) => Promise<Response>;
const handler = (Route.options as unknown as { server: { handlers: { POST: Handler } } }).server.handlers.POST;
const post = (b: unknown) => handler({ request: new Request("http://x/api/background", { method: "POST", body: JSON.stringify(b) }) });
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jF1sAAAAASUVORK5CYII=";
const kv = { dataUrl: `data:image/png;base64,${png}`, name: "kv.png" };
const env = { ...process.env };
afterEach(() => { process.env = { ...env }; vi.unstubAllGlobals(); });

describe("视频号背景图", () => {
  it("填写日期地点但未验证真实发布UI时省略", () => {
    expect(safeOptionalInfo("2026年11月2日", "上海")).toEqual({ date: undefined, place: undefined });
  });
  it("只有截图没有人工顶部确认仍省略日期地点", () => {
    expect(safeOptionalInfo("2026年11月2日", "上海", { screenshotProvided: true, topVerified: false })).toEqual({ date: undefined, place: undefined });
  });
  it("无截图不能仅凭确认允许日期地点", () => {
    expect(safeOptionalInfo("2026年11月2日", "上海", { screenshotProvided: false, topVerified: true })).toEqual({ date: undefined, place: undefined });
  });
  it("对照真实截图确认顶部空位后保留用户日期地点", () => {
    expect(safeOptionalInfo(" 2026年11月2日 ", " 上海 ", { screenshotProvided: true, topVerified: true })).toEqual({ date: "2026年11月2日", place: "上海" });
  });
  it("已核验但未填写的可选信息不编造", () => {
    expect(safeOptionalInfo("", undefined, { screenshotProvided: true, topVerified: true })).toEqual({ date: undefined, place: undefined });
  });
  it("质检标记格式错误不调用模型", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    expect((await post({ kv, review: { screenshotProvided: "true", topVerified: true } })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it.each([false, true])("真实编辑请求日期地点由顶部核验状态%j控制", async (verified) => {
    process.env["IMAGE_API_KEY"] = "test-key";
    process.env["IMAGE_API_SUPPORTS_EDITS"] = "true";
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: [{ b64_json: "aW1hZ2U=" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await post({ kvs: [kv], name: "品牌大会", date: "2026年11月2日", place: "上海", review: { screenshotProvided: true, topVerified: verified } });
    expect(res.status).toBe(200);
    const body = fetchMock.mock.calls[0]?.[1]?.body as FormData;
    const prompt = String(body.get("prompt"));
    expect(prompt.includes("2026年11月2日")).toBe(verified);
    expect(prompt.includes("上海")).toBe(verified);
    expect(prompt).not.toContain("1728");
    expect(body.getAll("image[]")).toHaveLength(1);
  });
  it("v1.2模型指令管理连续背景与纯净最终图", () => {
    const p = buildBackgroundPrompt({ type: "大会活动", video: DEFAULT_VIDEO, refs: { kv: 5, logo: 0, asset: 0 } });
    expect(p).toContain("不是三段硬拼");
    expect(p).toContain("严禁y480/y1536突然硬切");
    expect(p).toContain("最终背景禁止黑色视频块、视频静帧、平台UI、分区线、安全线、尺寸标签和诊断文字");
    expect(p).toContain("秒数、耳机、地点标签、简介、互动图标");
    expect(p).toContain("第1至第5张");
    expect(p).not.toContain("底部区的上半部");
  });
  it("默认视频遮挡为 x0–1080、y704–1312", () => {
    expect(DEFAULT_VIDEO).toEqual({ x: 0, y: 704, w: 1080, h: 608 });
  });
  it("视频框不会超出 1080×1920 画布", () => {
    expect(clampVideo({ x: 900, y: 1800, w: 1080, h: 608 })).toEqual({ x: 0, y: 1312, w: 1080, h: 608 });
  });
  it("比例相差大时补边而不裁切", () => {
    const r = fitRect(1024, 1536);
    expect(r.mode).toBe("pad");
    expect(r.w).toBe(1080);
    expect(r.h).toBeCloseTo(1620);
  });
  it("缺少主KV时拒绝", async () => {
    const res = await post({ type: "大会活动" });
    expect(res.status).toBe(400);
  });
  it("服务未开启参考图输入时不调用生成", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    process.env["IMAGE_API_KEY"] = "k";
    process.env["IMAGE_API_SUPPORTS_EDITS"] = "false";
    const res = await post({ kv });
    expect(res.status).toBe(501);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("主KV、Logo与素材以三张真实图片提交编辑接口", async () => {
    process.env["IMAGE_API_KEY"] = "test-key";
    process.env["IMAGE_API_SUPPORTS_EDITS"] = "true";
    process.env["IMAGE_API_BASE_URL"] = "https://image-provider.test/v1";
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: [{ b64_json: "aW1hZ2U=" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await post({ kv, logos: [{ ...kv, name: "logo.png" }], assets: [{ ...kv, name: "asset.png" }] });
    expect(res.status).toBe(200);
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://image-provider.test/v1/images/edits");
    const body = fetchMock.mock.calls[0]?.[1]?.body as FormData;
    const images = body.getAll("image[]") as File[];
    expect(images.map((image) => image.name)).toEqual(["kv.png", "logo.png", "asset.png"]);
    expect(images.every((image) => image.size === atob(png).length && image.type === "image/png")).toBe(true);
    expect(await res.json()).toEqual({ image: "data:image/png;base64,aW1hZ2U=", size: "1024x1792" });
  });
  it("不支持编辑接口时明确报错且不改用文生图", async () => {
    process.env["IMAGE_API_KEY"] = "test-key";
    process.env["IMAGE_API_SUPPORTS_EDITS"] = "true";
    const fetchMock = vi.fn().mockResolvedValue(new Response("Not found", { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    const res = await post({ kv, assets: [kv] });
    expect(res.status).toBe(501);
    expect(await res.json()).toEqual({ error: "图片服务不支持参考图编辑接口（/images/edits 返回 404），无法根据主KV生成。" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("未填写日期地点时提示词禁止生成文字", () => {
    const p = buildBackgroundPrompt({ type: "其他", video: DEFAULT_VIDEO, refs: { kv: 1, logo: 0, asset: 0 } });
    expect(p).toContain("不要生成任何标题、口号、日期或地点文字");
  });
  it.each([1, 5])("%i张KV全部按顺序发送真实图片文件", async (count) => {
    process.env["IMAGE_API_KEY"] = "test-key";
    process.env["IMAGE_API_SUPPORTS_EDITS"] = "true";
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: [{ b64_json: "aW1hZ2U=" }] }));
    vi.stubGlobal("fetch", fetchMock);
    const kvs = Array.from({ length: count }, (_, i) => ({ ...kv, name: `kv-${i + 1}.png` }));
    const res = await post({ kvs, logos: [{ ...kv, name: "logo.png" }], assets: [{ ...kv, name: "asset.png" }] });
    expect(res.status).toBe(200);
    const form = fetchMock.mock.calls[0]?.[1]?.body as FormData;
    const files = form.getAll("image[]") as File[];
    expect(files.map((f) => f.name)).toEqual([...kvs.map((f) => f.name), "logo.png", "asset.png"]);
    for (const file of files.slice(0, count)) {
      const data = await new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => reader.result instanceof ArrayBuffer ? resolve(reader.result) : reject(new Error("读取失败"));
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(file);
      });
      const bytes = new Uint8Array(data);
      expect(Array.from(bytes)).toEqual(Array.from(atob(png), (c) => c.charCodeAt(0)));
    }
  });
  it("6张KV拒绝且不调用模型", async () => {
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    const res = await post({ kvs: Array(6).fill(kv) });
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("空KV数组不回退到旧kv", async () => {
    expect((await post({ kvs: [], kv })).status).toBe(400);
  });
  it.each(["logos", "assets"])("%s保留4张上限", async (key) => {
    process.env["IMAGE_API_KEY"] = "test-key";
    process.env["IMAGE_API_SUPPORTS_EDITS"] = "true";
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ data: [{ b64_json: "aW1hZ2U=" }] }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await post({ kvs: [kv], [key]: Array(4).fill(kv) })).status).toBe(200);
    fetchMock.mockClear();
    expect((await post({ kvs: [kv], [key]: Array(5).fill(kv) })).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("无效图片和伪造格式拒绝", async () => {
    expect((await post({ kvs: [{ dataUrl: "data:image/png;base64,YmFk" }] })).status).toBe(400);
    expect((await post({ kvs: [{ dataUrl: `data:image/webp;base64,${png}` }] })).status).toBe(400);
    expect((await post({ kvs: "invalid" })).status).toBe(400);
    expect((await post(null)).status).toBe(400);
  });
  it("单图8MB上限及8192边长和3200万像素限制", () => {
    expect(() => validateImage(new Uint8Array(MAX_IMAGE_BYTES + 1), "image/png")).toThrow();
    const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
    const view = new DataView(bytes.buffer);
    view.setUint32(16, 8192); view.setUint32(20, 1);
    expect(validateImage(bytes, "image/png").width).toBe(8192);
    view.setUint32(16, 8193);
    expect(() => validateImage(bytes, "image/png")).toThrow();
    view.setUint32(16, 8000); view.setUint32(20, 4000);
    expect(validateImage(bytes, "image/png").height).toBe(4000);
    view.setUint32(20, 4001);
    expect(() => validateImage(bytes, "image/png")).toThrow();
  });
  it("总图片字节上限为20MB", () => {
    expect(() => validateTotalBytes(20 * 1024 * 1024)).not.toThrow();
    expect(() => validateTotalBytes(20 * 1024 * 1024 + 1)).toThrow();
  });
  it("后端拒绝合计超过20MB的真实图片字节", async () => {
    const bytes = new Uint8Array(Math.ceil(20 * 1024 * 1024 / 3) + 1);
    bytes.set(Uint8Array.from(atob(png), (c) => c.charCodeAt(0)));
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    const big = { dataUrl: `data:image/png;base64,${btoa(bin)}` };
    const res = await post({ kvs: [big, big, big] });
    expect(res.status).toBe(400);
  });
  it("总请求超过28MB返回413，包括未声明长度的流", async () => {
    const headerRes = await handler({ request: new Request("http://x/api/background", { method: "POST", headers: { "content-length": String(MAX_REQUEST_BYTES + 1) }, body: "{}" }) });
    expect(headerRes.status).toBe(413);
    const stream = new ReadableStream({ start(c) { c.enqueue(new Uint8Array(MAX_REQUEST_BYTES)); c.enqueue(new Uint8Array(1)); c.close(); } });
    const res = await handler({ request: new Request("http://x/api/background", { method: "POST", body: stream, duplex: "half" } as RequestInit) });
    expect(res.status).toBe(413);
  });
});
