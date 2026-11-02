import { supabase } from '@/integrations/supabase/client';
import type { ScriptInput } from './model';
export async function callScript(input:ScriptInput) {
  const {data}=await supabase.auth.getSession();
  if(!data.session) throw new Error('请先登录后生成脚本');
  const response=await fetch('/api/script',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify(input)});
  const result=await response.json(); if(!response.ok) throw new Error(result.error || '生成失败'); return result as {basic_info:string;narration:string;quality_check:string;template_id:string;template_name:string;case_ids:string[]};
}