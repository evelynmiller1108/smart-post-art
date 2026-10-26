import { describe, it, expect, afterEach, vi } from "vitest";
import { Route } from "@/routes/api/background";
import { DEFAULT_VIDEO, clampVideo, fitRect } from "@/lib/background/layout";
import { buildBackgroundPrompt } from "@/lib/background/skill.server";

type Handler = (o: { request: Request }) => Promise<Response>;
const handler = (Route.options as unknown as { server: { handlers: { POST: Handler } } }).server.handlers.POST;
const post = (b: unknown) => handler({ request: new Request("http://x/api/background", { method: "POST", body: JSON.stringify(b) }) });
const kv = { dataUrl: "data:image/png;base64,iVBORw0KGgo=", name: "kv.png" };
const env = { ...process.env };
afterEach(() => { process.env = { ...env }; vi.unstubAllGlobals(); });

describe("视频号背景图", () => {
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
    expect(images.every((image) => image.size === 8 && image.type === "image/png")).toBe(true);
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
});
