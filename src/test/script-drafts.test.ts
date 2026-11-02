import { describe, expect, it } from 'vitest';
import { describeDbError, pickOutput, validateDraft } from '@/lib/script/drafts';
const input = { account: 'PC圈AI探姐', category: 'AI展会', topic: '主题', duration: 90, summary: '', materials: '', focus: '', references: '', requirements: '', template: 'auto', hook: '核心发现', voice: '自然纪实', exposure: '自然', emphasis: '真实体验', current: '', selection: '', revision: '' } as const;
const out = { basic_info: 'a', narration: 'b', quality_check: 'c' };
describe('草稿保存', () => {
  it('只保存三个输出字段，去掉生成结果的模板名与案例', () => {
    expect(Object.keys(pickOutput({ ...out, template_name: 'x', case_ids: [] } as never)).sort()).toEqual(['basic_info', 'narration', 'quality_check']);
  });
  it('口播稿超过20000字被拒', () => { expect(validateDraft(input, { ...out, narration: 'x'.repeat(20001) })).toContain('20000'); });
  it('主题超过200字被拒', () => { expect(validateDraft({ ...input, topic: 'x'.repeat(201) }, out)).toContain('200'); });
  it('合法内容通过', () => { expect(validateDraft(input, out)).toBeNull(); });
  it('错误含阶段与代码', () => {
    expect(describeDbError('draft', { code: '23514' })).toContain('23514');
    expect(describeDbError('draft', { code: 'P0002' })).toContain('不属于当前账号');
    expect(describeDbError('refresh', { code: 'PGRST301' })).toContain('刷新近期开稿');
  });
});
