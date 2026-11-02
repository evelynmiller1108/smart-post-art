import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { ConnectionTest } from './connection-test';
import { BookOpen, Copy, Download, Save, WandSparkles, FileText, History, Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { Tables } from '@/integrations/supabase/types';
import { accountOptions, emptySettings, loadSettings } from '@/lib/custom-accounts';
import { blankOutput, coverCategory, estimateDuration, scriptCategories, type ScriptInput, type ScriptOutput } from '@/lib/script/model';
import { callScript, testScriptConnection } from '@/lib/script/client';
import { downloadDocx } from '@/lib/script/files';
import { ReferenceSources } from './reference-sources';
/** Hints only (HTML placeholder): never part of input state, the model request or saved drafts. */
export const placeholders={
  summary:'例：2026某AI大会，主题……，重点是AI如何进入企业办公场景；或产品发布背景、解决的痛点（不确定可留空）',
  materials:'例：大会主论坛、展台实拍、产品操作录屏、主持人出镜、嘉宾原声（只填已有或确定可拍的素材）',
  focus:'例：大会主题、2个最值得讲的亮点、产品实测结果、ThinkPad与大学生创新生产力的联系（关键词用逗号分隔）',
  requirements:'例：90秒内、开头设置悬念、专业自然、减少宣传腔、品牌自然露出、不得编造现场体验',
};
import { fieldClass, ScriptField } from './fields';
import { describeDbError, pickOutput, saveDraftWithVersion, validateDraft } from '@/lib/script/drafts';
import { ScriptAccountButton, useScriptAuth } from '@/lib/script/auth';
const initial:ScriptInput={account:'PC圈AI探姐',category:'AI展会',topic:'',duration:90,summary:'',materials:'',focus:'',references:'',requirements:'',template:'auto',hook:'核心发现',voice:'自然纪实',exposure:'自然',emphasis:'真实体验',current:'',selection:'',revision:''};
export function ScriptWorkspace(){
  const navigate=useNavigate();
  const [input,setInput]=useState(initial); const [settings,setSettings]=useState(emptySettings);
  const [output,setOutput]=useState<ScriptOutput>(blankOutput); const [tab,setTab]=useState<keyof ScriptOutput>('basic_info');
  const [busy,setBusy]=useState(false); const [notice,setNotice]=useState(''); const {userId}=useScriptAuth();const signed=!!userId;
  const [configured,setConfigured]=useState<boolean|null>(null); const [templates,setTemplates]=useState<Tables<'script_templates'>[]>([]);
  const [drafts,setDrafts]=useState<Tables<'script_drafts'>[]>([]);const [draftId,setDraftId]=useState('');
  const [versions,setVersions]=useState<Tables<'script_versions'>[]>([]);const [templateId,setTemplateId]=useState('');
  const [revision,setRevision]=useState(''); const [selection,setSelection]=useState<{start:number;end:number;text:string}|null>(null);
  const editor=useRef<HTMLTextAreaElement>(null); const saving=useRef(false);
  const patch=<K extends keyof ScriptInput>(key:K,value:ScriptInput[K])=>setInput(i=>({...i,[key]:value}));
  useEffect(()=>{setSettings(loadSettings());fetch('/api/script').then(r=>r.json()).then(j=>setConfigured(j.configured)).catch(()=>setConfigured(false));
    supabase.from('script_templates').select('*').order('id').then(({data,error})=>{if(error)setNotice('模板读取失败，请稍后重试');else setTemplates(data ?? []);});
  },[]);
  useEffect(()=>{if(signed)void refreshDrafts().catch(e=>setNotice(e.message));else{setDrafts([]);setVersions([]);}},[signed]);
  async function refreshDrafts(){ const {data,error}=await supabase.from('script_drafts').select('*').order('updated_at',{ascending:false}).limit(15); if(error)throw new Error(describeDbError('refresh',error));setDrafts(data ?? []); }
  async function run(revise=false){
    setNotice(''); if(!input.topic.trim() || !input.category || !Number.isFinite(input.duration) || input.duration<10){setNotice('请填写主题、栏目和有效时长');return;}
    if(!signed){setNotice('请先登录；稿件与知识库不开放匿名访问');return;}
    if(revise && (!output.narration || !revision.trim())){setNotice('请先填写口播稿与修改要求');return;}
    const captured=selection;setBusy(true);
    try{const result=await callScript({...input,current:revise?output.narration:'',selection:revise?captured?.text || '':'',revision:revise?revision:''});
      if(revise && captured){setOutput(o=>({...o,narration:o.narration.slice(0,captured.start)+result.narration+o.narration.slice(captured.end)}));}
      else setOutput(pickOutput(result));
      setTemplateId(result.template_id);setSelection(null);setTab('narration');setNotice(`已使用模板 ${result.template_id} · ${result.template_name}${result.case_ids.length?`，参考${result.case_ids.length}篇优选案例的方法`:''}；事实仍需人工核验`);
    }catch(e){setNotice(e instanceof Error?e.message:'生成失败');}finally{setBusy(false);}
  }
  async function save(){
    if(saving.current)return;
    if(!signed || !userId){setNotice('保存草稿需要登录');return;}
    const invalid=validateDraft(input,output);if(invalid){setNotice(invalid);return;}
    saving.current=true;setBusy(true);
    try{const d=await saveDraftWithVersion(draftId,input,output,templateId);setDraftId(d.id);
      const warn:string[]=[];
      await refreshDrafts().catch(e=>warn.push(e.message));await loadVersions(d.id).catch(e=>warn.push(e.message));
      setNotice(warn.length?`草稿与新版本已保存；${warn.join('；')}`:'草稿与新版本已保存');
    }catch(e){setNotice(e instanceof Error?e.message:'保存草稿失败，请稍后重试');}finally{saving.current=false;setBusy(false);}
  }
  async function loadVersions(id:string){const {data,error}=await supabase.from('script_versions').select('*').eq('draft_id',id).order('created_at',{ascending:false});if(error)throw new Error(describeDbError('versions',error));setVersions(data ?? []);}
  function open(d:Tables<'script_drafts'>){setDraftId(d.id);setInput({...initial,...(typeof d.input==='object' && d.input && !Array.isArray(d.input)?d.input:{}),account:d.account,category:d.category,topic:d.title,duration:d.duration} as ScriptInput);setOutput({basic_info:d.basic_info,narration:d.narration,quality_check:d.quality_check});setTemplateId(d.template_id);setSelection(null);void loadVersions(d.id).catch(e=>setNotice(e.message));}
  const options=accountOptions(settings);const chosen=options.find(a=>a.name===input.account);const categories=chosen?scriptCategories(chosen):[];
  const whole=['脚本基本信息\n'+output.basic_info,'完整口播稿\n'+output.narration,'脚本质量检查\n'+output.quality_check];
  function handoff(){const data={account:input.account,category:coverCategory(input.account,input.category),title:input.topic.slice(0,40),keywords:input.focus || input.topic};try{sessionStorage.setItem('smart-post-art:script-cover',JSON.stringify(data));navigate({to:'/'});}catch{setNotice('浏览器无法暂存封面信息');}}
  return <>
    <div className="mb-7 flex flex-wrap items-center justify-between gap-4"><div><h2 className="text-2xl font-black">AI脚本生成</h2><p className="mt-1 text-sm text-muted-foreground">{signed?'私人创作空间':'尚未登录 · 草稿与私密知识库已锁定'}</p></div><div className="flex flex-wrap gap-2"><Button asChild variant="outline"><Link to="/script-library"><BookOpen/>脚本知识库</Link></Button><ScriptAccountButton/></div></div>
    {configured===false && <div role="status" className="mb-5 border-l-4 border-warning-foreground bg-warning px-4 py-3 text-sm text-warning-foreground">需配置文本模型：TEXT_API_KEY / TEXT_API_BASE_URL / TEXT_API_MODEL（也支持 OPENAI_API_KEY）。当前不会调用图片模型或模拟成功。</div>}
    <div className="grid gap-8 lg:grid-cols-[minmax(0,38fr)_minmax(0,62fr)]">
      <section className="min-w-0 space-y-5">
        <div className="grid grid-cols-2 gap-3"><ScriptField label="账号"><select aria-label="脚本账号" className={fieldClass} value={input.account} onChange={e=>setInput(i=>({...i,account:e.target.value,category:''}))}>{options.map(a=><option key={a.id}>{a.name}</option>)}</select></ScriptField><ScriptField label="栏目"><select aria-label="脚本栏目" className={fieldClass} value={input.category} onChange={e=>patch('category',e.target.value)}><option value="">请选择栏目</option>{categories.map(c=><option key={c}>{c}</option>)}</select></ScriptField></div>
        <ScriptField label="主题 *"><input aria-label="脚本主题" className={fieldClass} maxLength={200} value={input.topic} onChange={e=>patch('topic',e.target.value)}/></ScriptField>
        <ScriptField label="视频时长 *"><div className="flex flex-wrap gap-2">{[60,90,120].map(n=><Button key={n} variant={input.duration===n?'secondary':'outline'} size="sm" onClick={()=>patch('duration',n)}>{n}秒</Button>)}<input aria-label="自定义时长（秒）" type="number" min={10} max={1800} className={`${fieldClass} max-w-28`} value={input.duration} onChange={e=>patch('duration',Number(e.target.value))}/></div></ScriptField>
        {([['summary','简介'],['materials','现场可用素材'],['focus','重点内容 / 关键词']] as const).map(([key,label])=><ScriptField key={key} label={label}><textarea aria-label={label} placeholder={placeholders[key]} className={`${fieldClass} min-h-20 placeholder:text-muted-foreground/60`} value={input[key]} onChange={e=>patch(key,e.target.value)} maxLength={key==='materials'?5000:3000}/></ScriptField>)}
        <ReferenceSources value={input.references} onChange={v=>patch('references',v)} signed={signed} disabled={busy} notify={setNotice}/>
        <ScriptField label="特殊要求"><textarea aria-label="特殊要求" placeholder={placeholders.requirements} className={`${fieldClass} min-h-20 placeholder:text-muted-foreground/60`} value={input.requirements} onChange={e=>patch('requirements',e.target.value)} maxLength={3000}/></ScriptField>
        <details className="border-y border-border py-4"><summary className="cursor-pointer text-sm font-semibold">高级设置</summary><div className="mt-4 space-y-4"><ScriptField label="叙事模板"><select className={fieldClass} value={input.template} onChange={e=>patch('template',e.target.value)}><option value="auto">智能推荐</option>{templates.map(t=><option key={t.id} value={t.id}>{t.id} · {t.name}</option>)}</select></ScriptField>{([['hook','钩子风格',['核心发现','痛点提问','反差观察']],['voice','口播风格',['自然纪实','清晰教学','观点评论']],['exposure','品牌露出',['无','自然','重点']],['emphasis','内容侧重点',['真实体验','产品价值','行业观察','操作教学']]] as const).map(([key,label,values])=><ScriptField label={label} key={key}><select className={fieldClass} value={input[key]} onChange={e=>setInput(i=>({...i,[key]:e.target.value}))}>{values.map(v=><option key={v}>{v}</option>)}</select></ScriptField>)}</div></details>
        <Button className="w-full" disabled={busy} onClick={()=>run()}><WandSparkles/>{busy?'处理中…':'AI生成脚本'}</Button>
        {!signed && <p className="text-xs text-muted-foreground">生成与保存需登录；内部稿件不会公开。</p>}
        {signed && configured!==false && <ConnectionTest disabled={busy} run={testScriptConnection}/>}
      </section>
      <section className="min-w-0">
        <div className="flex flex-wrap gap-2 border-b border-border pb-4"><Button variant="outline" size="sm" disabled={!output.narration} onClick={()=>navigator.clipboard.writeText(whole.join('\n\n')).then(()=>setNotice('全文已复制')).catch(()=>setNotice('复制失败，请手动选择文字'))}><Copy/>全文复制</Button><Button variant="outline" size="sm" disabled={!output.narration} onClick={()=>downloadDocx(input.topic,whole).catch(e=>setNotice(e.message))}><Download/>下载docx</Button><Button variant="outline" size="sm" disabled={busy} onClick={save}><Save/>保存草稿 / 版本</Button><Button variant="outline" size="sm" disabled={!input.topic} onClick={handoff}><ImageIcon/>生成封面</Button></div>
        <div role="tablist" aria-label="脚本结果" className="mt-5 grid grid-cols-3 border-b border-border">{([['basic_info','脚本基本信息'],['narration','完整口播稿'],['quality_check','脚本质量检查']] as const).map(([key,label])=><Button role="tab" aria-selected={tab===key} key={key} variant={tab===key?'secondary':'ghost'} className="h-auto min-h-11 whitespace-normal rounded-none text-xs sm:text-sm" onClick={()=>{setTab(key);setSelection(null);}}>{label}</Button>)}</div>
        <div className="mt-4 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span>{templateId?`叙事模板 ${templateId}`:'尚未生成'} · {output.narration.replace(/\s/g,'').length}字</span><span>估计 {estimateDuration(output.narration)}秒 / 目标 {input.duration}秒</span></div>
        <textarea ref={editor} aria-label={tab==='basic_info'?'脚本基本信息编辑':tab==='narration'?'完整口播稿编辑':'脚本质量检查编辑'} className={`${fieldClass} mt-3 min-h-[490px] resize-y bg-card text-base leading-8`} value={output[tab]} onChange={e=>{setOutput(o=>({...o,[tab]:e.target.value}));setSelection(null);}} onSelect={()=>{const el=editor.current;if(tab==='narration' && el && el.selectionEnd>el.selectionStart)setSelection({start:el.selectionStart,end:el.selectionEnd,text:el.value.slice(el.selectionStart,el.selectionEnd)});}} placeholder={tab==='narration'?'口播稿':'待生成'}/>
        <div className="mt-4 flex flex-wrap items-end gap-3"><div className="min-w-0 flex-1"><ScriptField label={selection?`局部修改 · 已选${selection.text.length}字`:'整篇AI修改'}><input aria-label="AI修改要求" className={fieldClass} value={revision} onChange={e=>setRevision(e.target.value)} maxLength={2000}/></ScriptField></div><Button variant="secondary" disabled={busy || !output.narration} onClick={()=>run(true)}><WandSparkles/>{selection?'修改选中段':'修改整篇'}</Button>{selection && <Button variant="ghost" onClick={()=>setSelection(null)}>取消选择</Button>}</div>
        {notice && <p role="status" className="mt-4 border-l-2 border-primary bg-muted px-4 py-3 text-sm leading-6">{notice}</p>}
        <div className="mt-8 grid gap-5 sm:grid-cols-2"><div><h3 className="mb-3 flex items-center gap-2 text-sm font-bold"><FileText size={16}/>近期开稿</h3>{drafts.length?drafts.map(d=><Button variant="ghost" className="h-auto w-full justify-start whitespace-normal text-left" key={d.id} onClick={()=>open(d)}>{d.title}</Button>):<p className="text-xs text-muted-foreground">暂无已保存草稿</p>}</div><div><h3 className="mb-3 flex items-center gap-2 text-sm font-bold"><History size={16}/>版本记录</h3>{versions.map((v,i)=><Button variant="ghost" className="h-auto w-full justify-start whitespace-normal text-left text-xs" key={v.id} onClick={()=>{setOutput({basic_info:v.basic_info,narration:v.narration,quality_check:v.quality_check});setNotice('已载入版本，保存将创建新版本');}}>版本{versions.length-i} · {new Date(v.created_at).toLocaleString('zh-CN')}</Button>)}</div></div>
      </section>
    </div>
  </>;
}