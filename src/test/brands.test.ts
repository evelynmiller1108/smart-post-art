import { describe, it, expect } from "vitest";
import { getBrand, categoryAfterAccountChange } from "@/lib/brands";

describe("账号分类", () => {
  it("AI圈PC探姐 分类", () => {
    expect(getBrand("AI圈PC探姐")?.categories).toEqual(["AI探展", "AI资讯", "AI产品", "AI工具", "AI探店", "AI探厂"]);
  });
  it("AI前沿实验室 分类", () => {
    expect(getBrand("AI前沿实验室")?.categories).toEqual(["AI资讯", "AI产品", "AI工具"]);
  });
  it("切换账号重置分类", () => {
    expect(categoryAfterAccountChange("AI前沿实验室")).toBe("");
  });
});
