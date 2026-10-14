import { pcTanjie } from "./pc-tanjie";
import { frontierLab } from "./frontier-lab";
import type { BrandProfile } from "./types";

export type { BrandProfile };
export const BRANDS: BrandProfile[] = [pcTanjie, frontierLab];

export function getBrand(name: string): BrandProfile | undefined {
  return BRANDS.find((b) => b.name === name);
}

/** 切换账号后，分类若不属于新账号则重置为空 */
export function categoryAfterAccountChange(_newAccount: string): string {
  return "";
}
