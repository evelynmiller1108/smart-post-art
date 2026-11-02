import { supabase } from '@/integrations/supabase/client';
import type { ScriptInput } from './model';
export async function callScript(input:ScriptInput) {
  const {data}=await supabase.auth.getSession();
  if(!data.session) throw new Error('请先登录后生成脚本');
  const response=await fetch('/api/script',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify(input)});
  const result=await response.json(); if(!response.ok) throw new Error(result.error || '生成失败'); return result as {basic_info:string;narration:string;quality_check:string;template_id:string;template_name:string;case_ids:string[]};
}export type ProbeResult={ok:boolean;status:number;duration_ms:number;code:string;message:string;request_id:string};
export type ConnectionResult={model:string;host:string;json_mode:string;max_tokens:number;basic:ProbeResult;json:ProbeResult|null};
export async function testScriptConnection(json:boolean):Promise<ConnectionResult> {
  const {data}=await supabase.auth.getSession();
  if(!data.session) throw new Error('请先登录后测试连接');
  const response=await fetch('/api/script-test',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify({json})});
  const result=await response.json(); if(!response.ok) throw new Error(result.error || '连接测试失败'); return result as ConnectionResult;
}
