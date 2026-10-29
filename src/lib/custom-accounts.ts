import { PUBLIC_BRANDS } from './brands/public';

export const ACCOUNT_STORAGE_KEY = 'smart-post-art:custom-accounts:v1';
export interface CustomAccount { id: string; name: string; styleDescription: string; logo?: string }
export interface AccountSettings { accounts: CustomAccount[]; categories: Record<string, string[]> }
export const emptySettings = (): AccountSettings => ({ accounts: [], categories: {} });
export function validName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 40 || /[\u0000-\u001f]/.test(value)) throw new Error('名称需为1–40个字符');
  return value.trim();
}
export function validLogo(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 1400000 && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(value);
}
export function accountOptions(settings: AccountSettings) {
  return [...PUBLIC_BRANDS, ...settings.accounts.map(a => ({ id: a.id, name: a.name, categories: [] as string[] }))].map(a => ({ ...a, categories: [...a.categories, ...(settings.categories[a.id] ?? [])] }));
}
export function saveAccount(settings: AccountSettings, account: CustomAccount): AccountSettings {
  const name = validName(account.name);
  if (PUBLIC_BRANDS.some(a => a.name === name) || settings.accounts.some(a => a.id !== account.id && a.name === name)) throw new Error('账号名称已存在');
  if (!/^custom-[a-zA-Z0-9-]+$/.test(account.id)) throw new Error('账号标识无效');
  if (account.styleDescription.length > 1000) throw new Error('风格说明最多1000字');
  if (account.logo && !validLogo(account.logo)) throw new Error('Logo格式无效或过大，请使用1MB以内的图片');
  const next = { ...account, name };
  return { ...settings, accounts: settings.accounts.some(a => a.id === account.id) ? settings.accounts.map(a => a.id === account.id ? next : a) : [...settings.accounts, next] };
}
export function deleteAccount(settings: AccountSettings, id: string): AccountSettings {
  if (!settings.accounts.some(a => a.id === id)) throw new Error('系统账号不可删除');
  const categories = { ...settings.categories }; delete categories[id];
  return { accounts: settings.accounts.filter(a => a.id !== id), categories };
}
export function saveCategory(settings: AccountSettings, id: string, name: string, old?: string): AccountSettings {
  const account = accountOptions(settings).find(a => a.id === id);
  if (!account) throw new Error('请先选择账号');
  const value = validName(name);
  if (old && !(settings.categories[id] ?? []).includes(old)) throw new Error('系统预置栏目不可修改');
  if (account.categories.some(c => c === value && c !== old)) throw new Error('栏目名称已存在');
  const list = settings.categories[id] ?? [];
  return { ...settings, categories: { ...settings.categories, [id]: old ? list.map(c => c === old ? value : c) : [...list, value] } };
}
export function deleteCategory(settings: AccountSettings, id: string, name: string): AccountSettings {
  if (!(settings.categories[id] ?? []).includes(name)) throw new Error('系统预置栏目不可删除');
  return { ...settings, categories: { ...settings.categories, [id]: settings.categories[id]?.filter(c => c !== name) ?? [] } };
}
export function parseSettings(raw: string | null): AccountSettings {
  if (!raw) return emptySettings();
  const data: unknown = JSON.parse(raw);
  if (!data || typeof data !== 'object') throw new Error('保存的数据无效');
  const obj = data as Partial<AccountSettings>;
  let settings = emptySettings();
  if (!Array.isArray(obj.accounts) || !obj.categories || typeof obj.categories !== 'object') throw new Error('保存的数据无效');
  for (const a of obj.accounts.slice(0, 100)) {
    try { if (a && typeof a.id === 'string' && typeof a.styleDescription === 'string') settings = saveAccount(settings, a); } catch { /* discard invalid entries */ }
  }
  for (const a of accountOptions(settings)) {
    const values = obj.categories[a.id];
    if (Array.isArray(values)) for (const value of values.slice(0, 100)) { try { settings = saveCategory(settings, a.id, value); } catch { /* discard duplicate or invalid entries */ } }
  }
  return settings;
}