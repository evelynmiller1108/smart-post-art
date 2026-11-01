import { PUBLIC_BRANDS } from './brands/public';

/** 仅在当前浏览器保存少量文本：自定义账号、风格说明和各账号新增栏目。不保存任何图片。 */
export const ACCOUNT_STORAGE_KEY = 'smart-post-art:custom-accounts:v1';
export interface CustomAccount { id: string; name: string; styleDescription: string }
export interface AccountSettings { accounts: CustomAccount[]; categories: Record<string, string[]> }
export interface AccountOption { id: string; name: string; categories: string[]; builtin: boolean; presetCategories: string[] }
export const emptySettings = (): AccountSettings => ({ accounts: [], categories: {} });

export function validName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('名称不能为空');
  const v = value.trim();
  if (v.length > 40) throw new Error('名称最多40个字符');
  if (/[\u0000-\u001f<>]/.test(v)) throw new Error('名称含有不支持的字符');
  return v;
}
export function validStyle(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw new Error('风格说明无效');
  if (value.length > 1000) throw new Error('风格说明最多1000字');
  return value.trim();
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export function accountOptions(settings: AccountSettings): AccountOption[] {
  const base = [
    ...PUBLIC_BRANDS.map(b => ({ id: b.id, name: b.name, presetCategories: b.categories, builtin: true })),
    ...settings.accounts.map(a => ({ id: a.id, name: a.name, presetCategories: [] as string[], builtin: false })),
  ];
  return base.map(a => ({ ...a, categories: [...a.presetCategories, ...(settings.categories[a.id] ?? [])] }));
}
export function saveAccount(settings: AccountSettings, account: CustomAccount): AccountSettings {
  const name = validName(account.name);
  if (PUBLIC_BRANDS.some(a => same(a.name, name))) throw new Error('不能与内置账号同名');
  if (settings.accounts.some(a => a.id !== account.id && same(a.name, name))) throw new Error('账号名称已存在');
  if (!/^custom-[a-zA-Z0-9-]+$/.test(account.id)) throw new Error('账号标识无效');
  const next = { id: account.id, name, styleDescription: validStyle(account.styleDescription) };
  const exists = settings.accounts.some(a => a.id === account.id);
  return { ...settings, accounts: exists ? settings.accounts.map(a => a.id === account.id ? next : a) : [...settings.accounts, next] };
}
export function deleteAccount(settings: AccountSettings, id: string): AccountSettings {
  if (!settings.accounts.some(a => a.id === id)) throw new Error('内置账号不可删除');
  const categories = { ...settings.categories }; delete categories[id];
  return { accounts: settings.accounts.filter(a => a.id !== id), categories };
}
export function saveCategory(settings: AccountSettings, id: string, name: string, old?: string): AccountSettings {
  const account = accountOptions(settings).find(a => a.id === id);
  if (!account) throw new Error('请先选择账号');
  const value = validName(name);
  const list = settings.categories[id] ?? [];
  if (old !== undefined && !list.includes(old)) throw new Error('内置分类不可修改');
  if (account.categories.some(c => same(c, value) && c !== old)) throw new Error('该账号下已有同名分类');
  return { ...settings, categories: { ...settings.categories, [id]: old !== undefined ? list.map(c => c === old ? value : c) : [...list, value] } };
}
export function deleteCategory(settings: AccountSettings, id: string, name: string): AccountSettings {
  if (!(settings.categories[id] ?? []).includes(name)) throw new Error('内置分类不可删除');
  return { ...settings, categories: { ...settings.categories, [id]: (settings.categories[id] ?? []).filter(c => c !== name) } };
}
/** 容错读取：单条坏数据被跳过，不整体丢弃，不按数量截断。 */
export function parseSettings(raw: string | null): AccountSettings {
  let settings = emptySettings();
  if (!raw) return settings;
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return settings; }
  if (!data || typeof data !== 'object') return settings;
  const obj = data as { accounts?: unknown; categories?: unknown };
  if (Array.isArray(obj.accounts)) for (const a of obj.accounts) {
    try { const x = a as CustomAccount; if (x && typeof x.id === 'string') settings = saveAccount(settings, { id: x.id, name: x.name, styleDescription: x.styleDescription ?? '' }); } catch { /* 跳过无效条目 */ }
  }
  const cats = obj.categories && typeof obj.categories === 'object' ? obj.categories as Record<string, unknown> : {};
  for (const a of accountOptions(settings)) {
    const values = cats[a.id];
    if (Array.isArray(values)) for (const v of values) { try { settings = saveCategory(settings, a.id, v as string); } catch { /* 跳过重复或无效条目 */ } }
  }
  return settings;
}
export function loadSettings(): AccountSettings {
  try { return parseSettings(window.localStorage.getItem(ACCOUNT_STORAGE_KEY)); } catch { return emptySettings(); }
}
export function storeSettings(s: AccountSettings): boolean {
  try { window.localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(s)); return true; } catch { return false; }
}
