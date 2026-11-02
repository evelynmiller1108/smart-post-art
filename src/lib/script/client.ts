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
export type UrlExtract={url:string;ok:boolean;title:string;text:string;error:string;truncated:boolean};
async function authedPost<T>(path:string,body:unknown,fallback:string):Promise<T>{
  const {data}=await supabase.auth.getSession();
  if(!data.session) throw new Error('请先登录');
  const response=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${data.session.access_token}`},body:JSON.stringify(body)});
  const result=await response.json().catch(()=>({error:fallback})); if(!response.ok) throw new Error(result.error || fallback); return result as T;
}
export const extractReferenceUrls=(urls:string[])=>authedPost<{results:UrlExtract[]}>('/api/script-reference-url',{urls},'网页提取失败');
export const recognizeReferenceImage=(name:string,image:string)=>authedPost<{text:string;model:string}>('/api/script-reference-image',{name,image},'图片识别失败');
/** Downscale to ≤2000px JPEG in the browser so only a bounded data URL is sent; nothing is stored. */
export async function imageToDataUrl(file:File):Promise<string>{
  const bitmap=await createImageBitmap(file).catch(()=>{throw new Error(`${file.name}：图片无法解码`);});
  const scale=Math.min(1,2000/Math.max(bitmap.width,bitmap.height));
  const canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('浏览器无法处理图片');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const url=canvas.toDataURL('image/jpeg',0.9);if(url.length>4_900_000)throw new Error(`${file.name}：压缩后仍过大`);return url;
}
