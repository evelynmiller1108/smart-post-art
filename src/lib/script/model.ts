import { z } from 'zod';
import type { AccountOption } from '@/lib/custom-accounts';
export const scriptInput = z.object({
  account: z.string().trim().min(1).max(40), category: z.string().trim().min(1).max(40),
  topic: z.string().trim().min(1, '主题不能为空').max(200), duration: z.number().int().min(10).max(1800),
  summary: z.string().max(3000).default(''), materials: z.string().max(5000).default(''),
  focus: z.string().max(3000).default(''), references: z.string().max(40000).default(''),
  requirements: z.string().max(3000).default(''), template: z.string().max(80).default('auto'),
  hook: z.string().max(100).default('核心发现'), voice: z.string().max(100).default('自然纪实'),
  exposure: z.enum(['无','自然','重点']).default('自然'), emphasis: z.string().max(200).default('真实体验'),
  current: z.string().max(20000).default(''), selection: z.string().max(10000).default(''),
  revision: z.string().max(2000).default(''),
});
export type ScriptInput = z.infer<typeof scriptInput>;
export const outputSchema = z.object({ basic_info: z.string().max(10000), narration: z.string().max(20000), quality_check: z.string().max(10000) });
export type ScriptOutput = z.infer<typeof outputSchema>;
export const blankOutput = (): ScriptOutput => ({ basic_info: '', narration: '', quality_check: '' });
export function scriptCategories(account: AccountOption): string[] {
  return account.id === 'pc-tanjie' ? [...new Set(['AI展会','AI产品','AI工具','AI探店','AI探厂','其他', ...account.categories.filter(c => !['AI探展','AI资讯'].includes(c))])] : account.categories;
}
export function coverCategory(account: string, category: string) { return account === 'PC圈AI探姐' ? category === 'AI展会' ? 'AI探展' : category === '其他' ? 'AI资讯' : category : category; }
export function estimateDuration(text: string) { return Math.round(text.replace(/\s/g, '').length / 4); }
export const libraryTypes = ['AI展会与会议','品牌与校园活动','AI产品','AI工具与工作流','AI资讯与知识','PC探厂','PC探店'];
export const expectedCounts = [16,10,6,6,2,1,1];