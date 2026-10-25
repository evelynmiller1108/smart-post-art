import { describe, it, expect, afterEach } from "vitest";
import { Route } from "@/routes/api/background";
import { DEFAULT_VIDEO, clampVideo, fitRect } from "@/lib/background/layout";
import { buildBackgroundPrompt } from "@/lib/background/skill.server";

type Handler = (o: { request: Request }) => Promise<Response>;
const handler = (Route.options as { server: { handlers: { POST: Handler } } }).server.handlers.POST;
const post = (b: unknown) => handler({ request: new Request("http://x/api/background", { method: "POST", body: JSON.stringify(b) }) });
const kv = { dataUrl: "data:image/png;base64,iVBORw0KGgo=", name: "kv.png" };
const env = { ...process.env };
afterEach(() => { process.env = { ...env }; });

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
    process.env["IMAGE_API_KEY"] = "k";
    process.env["IMAGE_API_SUPPORTS_EDITS"] = "false";
    const res = await post({ kv });
    expect(res.status).toBe(501);
  });
  it("未填写日期地点时提示词禁止生成文字", () => {
    const p = buildBackgroundPrompt({ type: "其他", video: DEFAULT_VIDEO, refs: { kv: 1, logo: 0, asset: 0 } });
    expect(p).toContain("不要生成任何标题、口号、日期或地点文字");
  });
});
