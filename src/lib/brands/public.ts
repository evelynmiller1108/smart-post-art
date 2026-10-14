import { pcTanjiePublic } from "./pc-tanjie";
import { frontierLabPublic } from "./frontier-lab";
import type { BrandPublic } from "./types";

export type { BrandPublic };

/**
 * 浏览器端唯一允许引用的账号资料。
 * 视觉规则与底部文案属于内部资产，只保留在 ./index.ts（服务端引用）。
 */
export const PUBLIC_BRANDS: BrandPublic[] = [pcTanjiePublic, frontierLabPublic];

export function getPublicBrand(name: string): BrandPublic | undefined {
  return PUBLIC_BRANDS.find((b) => b.name === name);
}

/** 切换账号后，分类若不属于新账号则重置为空 */
export function categoryAfterAccountChange(_newAccount: string): string {
  return "";
}
