import { supabase } from '@/integrations/supabase/client';
import type { ScriptInput, ScriptOutput } from './model';

export type SaveStage = 'draft' | 'refresh' | 'versions';
type DbError = { code?: string; message?: string; status?: number } | null | undefined;

/** Only the three persisted output columns — the generation result also carries template_name/case_ids which are not columns. */
export const pickOutput = (o: ScriptOutput): ScriptOutput => ({ basic_info: o.basic_info ?? '', narration: o.narration ?? '', quality_check: o.quality_check ?? '' });

export function validateDraft(input: ScriptInput, output: ScriptOutput): string | null {
  const t = input.topic.trim();
  if (!t) return '请填写主题';
  if (t.length > 200) return '主题最多200字';
  if (input.account.length > 40 || input.category.length > 40) return '账号或栏目名称最多40字';
  if (!Number.isInteger(input.duration) || input.duration < 10 || input.duration > 1800) return '时长需为10–1800秒的整数';
  if (output.basic_info.length > 10000) return '脚本基本信息最多10000字';
  if (output.narration.length > 20000) return '口播稿最多20000字';
  if (output.quality_check.length > 10000) return '质量检查最多10000字';
  if (JSON.stringify(input).length > 150000) return '输入资料合计过长，请精简参考资料';
  return null;
}

const stageLabel: Record<SaveStage, string> = { draft: '保存草稿', refresh: '刷新近期开稿', versions: '读取版本记录' };
export function describeDbError(stage: SaveStage, error: DbError): string {
  const code = error?.code ?? '';
  const head = `${stageLabel[stage]}失败`;
  const tail = code ? `（代码 ${code}）` : '';
  if (code === 'PGRST301' || code === '42501' || error?.status === 401 || /jwt|not_authenticated/i.test(error?.message ?? '')) return `${head}：登录已失效或无权限，请退出后重新登录${tail}`;
  if (code === 'P0002') return `${head}：该草稿不存在或不属于当前账号，请从近期开稿重新打开${tail}`;
  if (code === '23514') return `${head}：内容超出长度限制（主题≤200、口播稿≤20000字等）${tail}`;
  if (code === 'PGRST204' || code === 'PGRST202' || code === '42703') return `${head}：保存数据格式与数据库不一致，请刷新页面后重试${tail}`;
  if (!code && /fetch|network/i.test(error?.message ?? '')) return `${head}：网络连接失败，请检查网络后重试`;
  return `${head}，请稍后重试${tail}`;
}

/** Atomically saves the draft and a new version through a SECURITY INVOKER RPC (RLS + auth.uid() apply). */
export async function saveDraftWithVersion(draftId: string, input: ScriptInput, output: ScriptOutput, templateId: string) {
  const o = pickOutput(output);
  const { data, error } = await supabase.rpc('save_script_draft', {
    p_draft_id: draftId || (null as unknown as string), p_title: input.topic.trim(), p_account: input.account, p_category: input.category,
    p_duration: input.duration, p_input: { ...input }, p_basic_info: o.basic_info, p_narration: o.narration, p_quality_check: o.quality_check, p_template_id: templateId,
  });
  if (error || !data) throw new Error(describeDbError('draft', error));
  return data;
}
