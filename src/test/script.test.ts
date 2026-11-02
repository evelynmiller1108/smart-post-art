import { describe, expect, it, vi, afterEach } from 'vitest';
import { accountOptions, emptySettings, saveAccount, saveCategory } from '@/lib/custom-accounts';
import { blankOutput, coverCategory, expectedCounts, outputSchema, scriptCategories, scriptInput } from '@/lib/script/model';
import { normalizeRecord, validateDocument, parseJsonRecords, previewRecords, isDuplicateRecord, importRows } from '@/lib/script/files';
import { authenticated, boundedBody, systemPrompt, textConfig, enforceScriptQuota, serverClient } from '@/lib/script/service.server';
const input={account:'PC圈AI探姐',category:'AI展会',topic:'真实展会体验',duration:90};
afterEach(()=>vi.unstubAllEnvs());
describe('脚本账号与栏目',()=>{
  it('PC规范化栏目且保留原封面栏目',()=>{
    const pc=accountOptions(emptySettings())[0];expect(pc).toBeDefined();if(!pc)throw new Error('missing');
    expect(scriptCategories(pc)).toEqual(['AI展会','AI产品','AI工具','AI探店','AI探厂','其他']);
    expect(pc.categories).toEqual(['AI探展','AI资讯','AI产品','AI工具','AI探店','AI探厂']);
  });
  it('自定义账号只展示所属栏目',()=>{
    const s=saveCategory(saveAccount(emptySettings(),{id:'custom-s',name:'自定义脚本号',styleDescription:''}),'custom-s','纪实');
    const account=accountOptions(s).find(a=>a.id==='custom-s');if(!account)throw new Error('missing');
    expect(scriptCategories(account)).toEqual(['纪实']);
  });
  it('封面联动展会与其他规范回原栏目',()=>{expect(coverCategory('PC圈AI探姐','AI展会')).toBe('AI探展');expect(coverCategory('PC圈AI探姐','其他')).toBe('AI资讯');expect(coverCategory('自定义','其他')).toBe('其他');});
});
describe('JSON原稿导入与去重',()=>{
  it('映射scripts结构中的真实原文和所有分类质量字段',()=>{
    const [row]=parseJsonRecords(JSON.stringify({scripts:[{id:42,title:'原稿题目',originalScript:'用户真实原稿',primaryCategory:'AI工具与工作流',secondaryType:'横评',templateId:'T3',lenovoExposure:'自然',qualityIssues:['证据不足'],improvementSuggestions:['补充同标准对比'],referenceStatus:'优选',tags:['工具','对比']}]}));
    if(!row)throw new Error('missing');
    expect(normalizeRecord(row)).toEqual({sequence:'42',title:'原稿题目',original_text:'用户真实原稿',primary_type:'AI工具与工作流',secondary_type:'横评',template_id:'T3',brand_exposure:'自然',quality_issues:'证据不足',improvements:'补充同标准对比',reference_status:'优选',tags:['工具','对比']});
  });
  it('真实JSON文件读取且保留42条输入而不生成占位稿',async()=>{
    const text=JSON.stringify({scripts:Array.from({length:42},(_,i)=>({id:i+1,title:`原稿${i+1}`,originalScript:`原文${i+1}`}))});
    const file={name:'scripts.json',size:text.length,arrayBuffer:async()=>new TextEncoder().encode(text).buffer} as File;
    expect((await importRows(file)).length).toBe(42);
  });
  it('无效JSON和超过500篇拒绝',()=>{expect(()=>parseJsonRecords('{')).toThrow('JSON格式');expect(()=>parseJsonRecords('{}')).toThrow('scripts');expect(()=>parseJsonRecords(JSON.stringify(Array.from({length:501},()=>({}))))).toThrow('500');});
  it('缺失原文逐条失败，保留有效记录预览',()=>{const p=previewRecords([{title:'缺原文'},{title:'原稿',originalScript:'真实全文'}],[]);expect(p[0]?.error).toContain('缺少原始全文');expect(p[1]?.selected).toBe(true);});
  it('按当前用户传入记录的序号或标题判断重复',()=>{const own=[{sequence:'1',title:'自己的稿件'}];expect(isDuplicateRecord({sequence:'1',title:'不同题目'},own)).toBe(true);expect(isDuplicateRecord({sequence:'2',title:' 自己的稿件 '},own)).toBe(true);expect(isDuplicateRecord({sequence:'1',title:'不同题目'},[])).toBe(false);});
  it('同文件重复只默认选择首次记录',()=>{const p=previewRecords([{id:1,title:'原稿',originalScript:'真实全文'},{id:1,title:'重复原稿',originalScript:'真实全文'}],[]);expect(p.map(x=>x.selected)).toEqual([true,false]);expect(p[1]?.duplicate).toBe(true);});
  it('引用状态允许优选普通不建议且拒绝嵌套字段',()=>{for(const referenceStatus of ['优选','普通','不建议'])expect(normalizeRecord({title:'原稿',originalScript:'真实全文',referenceStatus}).reference_status).toBe(referenceStatus==='不建议'?'不建议作范文':referenceStatus);expect(()=>normalizeRecord({title:'原稿',originalScript:{text:'不能冒充原文'}})).toThrow('字段格式');});
});
describe('每用户文本限流',()=>{
  it('第20次允许、第21次拒绝且每小时20次',async()=>{
    let used=19;
    const client={rpc:vi.fn(async(name:string)=>{expect(name).toBe('consume_script_quota');return {data:{allowed:used++<20,retry_after:3600},error:null};})} as unknown as ReturnType<typeof serverClient>;
    await expect(enforceScriptQuota(client)).resolves.toBeUndefined();
    await expect(enforceScriptQuota(client)).rejects.toMatchObject({status:429,message:expect.stringContaining('每小时最多20次')});
  });
  it('限流失败不放行且不泄漏数据库错误',async()=>{const client={rpc:async()=>({data:null,error:{message:'private secret detail'}})} as unknown as ReturnType<typeof serverClient>;await expect(enforceScriptQuota(client)).rejects.toMatchObject({status:503,message:'请求额度校验失败，请稍后重试'});});
});
describe('脚本内容规则',()=>{
  it('必填主题与时长且允许60/90/120秒',()=>{expect(scriptInput.safeParse({...input,topic:''}).success).toBe(false);expect(scriptInput.safeParse({...input,duration:undefined}).success).toBe(false);for(const duration of [60,90,120])expect(scriptInput.parse({...input,duration}).duration).toBe(duration);});
  it('仅三部分输出并排除额外字段',()=>{expect(Object.keys(outputSchema.parse({...blankOutput(),storyboard:'not allowed'}))).toEqual(['basic_info','narration','quality_check']);});
  it('42篇分类计数严格符合用户提供',()=>{expect(expectedCounts).toEqual([16,10,6,6,2,1,1]);expect(expectedCounts.reduce((a,b)=>a+b,0)).toBe(42);});
  it('没有原文不导入占位稿件',()=>{expect(()=>normalizeRecord({题目:'目录'})).toThrow('缺少原始全文');});
  it('真实中文字段映射并保留引用状态',()=>{const r=normalizeRecord({序号:'42',题目:'工具实测',原始全文:'本次实际输入与产出',一级分类:'AI工具与工作流',模板:'T1',引用状态:'优选',标签:'实测，工具'});expect(r).toMatchObject({sequence:'42',title:'工具实测',original_text:'本次实际输入与产出',template_id:'T1',reference_status:'优选',tags:['实测','工具']});});
  it('无效引用状态拒绝',()=>expect(()=>normalizeRecord({题目:'稿',原文:'原文',引用状态:'已事实核验'})).toThrow('引用状态无效'));
  it('服务端指令只学习叙事方法，未知事实待核验',()=>{const prompt=systemPrompt(scriptInput.parse(input),[],{id:'E1',name:'大会+体验',structure:'核心发现',checks:'真实',materials:'实拍'},[]);expect(prompt).toContain('旧稿当事实');expect(prompt).toContain('无法确认标记【待核验】');expect(prompt).toContain('不得生成分镜或拍摄清单');});
});
describe('脚本服务安全',()=>{
  it('匿名直接请求不能使用私密服务',async()=>{await expect(authenticated(new Request('https://example.test/api/script'))).rejects.toMatchObject({status:401});});
  it('上传文件拒绝不支持格式与超限',()=>{expect(()=>validateDocument(new File(['x'],'bad.exe'))).toThrow();expect(()=>validateDocument(new File([new Uint8Array(8*1024*1024+1)],'big.txt'))).toThrow('8MB');});
  it('服务端流式限制超大请求',async()=>{await expect(boundedBody(new Request('https://example.test',{method:'POST',body:'x'.repeat(256*1024+1)}))).rejects.toMatchObject({status:413});});
  it('文本配置不误用图片密钥或模型',()=>{vi.stubEnv('TEXT_API_KEY','');vi.stubEnv('OPENAI_API_KEY','');vi.stubEnv('IMAGE_API_KEY','image-only');expect(textConfig().key).toBeFalsy();vi.stubEnv('TEXT_API_MODEL','gpt-image-2.5-flare');expect(()=>textConfig()).toThrow('文本模型');});
});
describe('连接测试接口', () => {
  it('未登录不调用模型', async () => {
    const { testConnection } = await import('@/lib/script/service.server');
    await expect(testConnection(new Request('https://x.test/api/script-test', { method: 'POST' }), { json: true })).rejects.toMatchObject({ status: 401 });
  });
});
