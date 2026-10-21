import { describe, it, expect, beforeAll } from "vitest";
import { Route } from "@/routes/api/generate";

type Handler = (o: { request: Request }) => Promise<Response>;

function post(body: unknown): Request {
  return new Request("http://localhost/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("生成接口的账号/分类校验", () => {
  let handler: Handler;

  beforeAll(() => {
    process.env["IMAGE_API_KEY"] = "test-key";
    // 指向本地不可达地址，确保测试不触碰真实图像服务
    process.env["IMAGE_API_BASE_URL"] = "http://127.0.0.1:9/v1";
    const handlers = (Route.options as { server?: { handlers?: { POST?: Handler } } }).server?.handlers;
    if (!handlers?.POST) throw new Error("generate 路由缺少 POST handler");
    handler = handlers.POST;
  });

  it("分类不属于该账号时拒绝（AI前沿实验室 无 AI探展）", async () => {
    const res = await handler({
      request: post({
        account: "AI前沿实验室",
        category: "AI探展",
        title: "本周AI重点动态",
        keywords: "大模型，发布",
        style: "auto",
      }),
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("分类与账号不匹配");
  });

  it("分类属于该账号时通过校验（PC圈AI探姐 有 AI探厂）", async () => {
    const res = await handler({
      request: post({
        account: "PC圈AI探姐",
        category: "AI探厂",
        title: "实探智能工厂",
        keywords: "机器人，产线",
        style: "auto",
      }),
    });
    // 校验通过的标志：不再是账号/分类类错误（此处因测试密钥无效，应为服务商错误）
    const body = await res.json();
    expect(body.error ?? "").not.toMatch(/分类|账号/);
    expect(res.status).not.toBe(400);
  });

  it("缺少关键词时拒绝", async () => {
    const res = await handler({
      request: post({ account: "PC圈AI探姐", category: "AI探展", title: "实探大会", keywords: "", style: "auto" }),
    });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("请填写关键词");
  });
});
