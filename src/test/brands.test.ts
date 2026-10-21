import { describe, it, expect } from "vitest";
import { getBrand, categoryAfterAccountChange } from "@/lib/brands";
import { getPublicBrand, PUBLIC_BRANDS } from "@/lib/brands/public";

describe("账号分类", () => {
  it("PC圈AI探姐 分类", () => {
    expect(getBrand("PC圈AI探姐")?.categories).toEqual(["AI探展", "AI资讯", "AI产品", "AI工具", "AI探店", "AI探厂"]);
  });
  it("AI前沿实验室 分类", () => {
    expect(getBrand("AI前沿实验室")?.categories).toEqual(["AI资讯", "AI产品", "AI工具"]);
  });
  it("切换账号重置分类", () => {
    expect(categoryAfterAccountChange("AI前沿实验室")).toBe("");
  });
});

describe("账号视觉规则不外漏", () => {
  it("浏览器端账号资料不含规则与底部文案", () => {
    expect(PUBLIC_BRANDS.length).toBe(2);
    for (const b of PUBLIC_BRANDS) {
      expect(b).not.toHaveProperty("rules");
      expect(b).not.toHaveProperty("footerText");
      expect(b).not.toHaveProperty("isStarter");
    }
  });
  it("浏览器端与服务端栏目一致", () => {
    for (const b of PUBLIC_BRANDS) {
      expect(getPublicBrand(b.name)?.categories).toEqual(getBrand(b.name)?.categories);
    }
  });
});
