import { useState } from 'react';
import { PlugZap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ConnectionResult, ProbeResult } from '@/lib/script/client';
function line(label:string,p:ProbeResult){
  return `${label}：${p.ok?'成功':'失败'}（HTTP ${p.status}，${(p.duration_ms/1000).toFixed(1)}秒${p.code?`，代码 ${p.code}`:''}${p.message && !p.ok?`，说明：${p.message}`:''}${p.request_id?`，请求ID ${p.request_id}`:''}）`;
}
export function ConnectionTest({disabled,run}:{disabled:boolean;run:(json:boolean)=>Promise<ConnectionResult>}){
  const [json,setJson]=useState(false); const [busy,setBusy]=useState(false); const [lines,setLines]=useState<string[]>([]);
  async function start(){
    if(!window.confirm(`测试连接会真实调用文本模型${json?'2':'1'}次（每次最多32个token，会产生少量费用），并占用1次每小时生成额度。不会生成或保存稿件。继续吗？`))return;
    setBusy(true);setLines([]);
    try{const r=await run(json);setLines([`当前模型：${r.model} · 服务地址：${r.host} · JSON模式：${r.json_mode} · 正式稿输出上限：${r.max_tokens} token`,line('基本对话',r.basic),r.json?line('JSON兼容（response_format）',r.json):json?'JSON兼容：基本对话失败，已跳过':'JSON兼容：未勾选，未测试']);}
    catch(e){setLines([e instanceof Error?e.message:'连接测试失败']);}finally{setBusy(false);}
  }
  return <div className="border-t border-border pt-4">
    <div className="flex flex-wrap items-center gap-3"><Button variant="outline" size="sm" disabled={disabled || busy} onClick={start}><PlugZap/>{busy?'测试中…':'测试连接'}</Button>
    <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" checked={json} onChange={e=>setJson(e.target.checked)}/>同时测试JSON兼容</label></div>
    <p className="mt-2 text-xs text-muted-foreground">仅诊断当前文本模型配置，结果不是稿件；点击后才会调用。</p>
    {lines.length>0 && <div role="status" aria-label="连接测试结果" className="mt-3 space-y-1 bg-muted px-3 py-2 text-xs leading-5">{lines.map(l=><p key={l}>{l}</p>)}</div>}
  </div>;
}
