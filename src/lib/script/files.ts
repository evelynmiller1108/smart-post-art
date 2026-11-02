import Papa from 'papaparse';
import type { TablesInsert } from '@/integrations/supabase/types';
export const MAX_FILE = 8 * 1024 * 1024;
export function validateDocument(file: File) {
  if (file.size > MAX_FILE) throw new Error('单文件最多8MB');
  if (!/\.(pdf|docx|txt|csv|xlsx|json)$/i.test(file.name)) throw new Error('不支持此资料格式');
}
export async function extractText(file: File): Promise<string> {
  validateDocument(file);
  const ext = file.name.split('.').pop()?.toLowerCase();
  let text = '';
  if (ext === 'txt' || ext === 'csv') text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
  else if (ext === 'docx') {
    const mammoth = await import('mammoth/mammoth.browser');
    text = (await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  } else if (ext === 'pdf') {
    const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')).default;
    const loadingTask = pdf.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const doc = await loadingTask.promise;
    try {
      if (doc.numPages > 50) throw new Error('PDF最多50页，请拆分上传');
      for (let i = 1; i <= doc.numPages; i++) {
        const content = await (await doc.getPage(i)).getTextContent();
        text += content.items.map(x => 'str' in x ? x.str : '').join(' ') + '\n';
      }
    } finally { await loadingTask.destroy(); }
  } else throw new Error('该文件请在知识库导入');
  if (!text.trim()) throw new Error('未读取到文字；扫描PDF需要先识别文字，不会假装分析');
  if (text.length > 40000) throw new Error('解析内容超过40000字，请拆分资料');
  return text.trim();
}
const aliases: Record<string, string[]> = {
  sequence:['序号','id','number'], title:['题目','标题'], original_text:['原始全文','原文','全文','originalScript','originalText','script'], primary_type:['一级分类','内容类型','primaryType','primaryCategory','category','contentType'],
  secondary_type:['二级','二级类型','secondaryType','secondaryCategory','subcategory'], template_id:['模板','templateId','template'], brand_exposure:['联想露出','brandExposure','lenovoExposure'], quality_issues:['质量问题','qualityIssues'],
  improvements:['改进建议','improvementSuggestions','qualitySuggestions','suggestions'], reference_status:['引用状态','referenceStatus'], tags:['标签'],
};
export function normalizeRecord(row: Record<string, unknown>): TablesInsert<'script_knowledge'> {
  row=Object.fromEntries(Object.entries(row).map(([key,value])=>[key.replace(/^\uFEFF/,'').trim(),value]));
  const get = (key: string) => {
    const value=row[key] ?? aliases[key]?.map(a=>row[a]).find(v=>v!==undefined) ?? '';
    if(Array.isArray(value)){if(!value.every(v=>typeof v==='string'))throw new Error(`${key}数组必须为文字`);return value.join('，').trim();}
    if(typeof value==='string' || typeof value==='number')return String(value).trim();
    throw new Error(`${key}字段格式无效，必须为文字或数字`);
  };
  if (!get('title')) throw new Error('缺少题目');
  if (get('title').length > 200) throw new Error('题目最多200字');
  if (!get('original_text')) throw new Error('缺少原始全文，不导入占位稿件');
  if (get('original_text').length > 40000) throw new Error('原文超过40000字');
  const status = get('reference_status')==='不建议'?'不建议作范文':get('reference_status') || '普通';
  if (!['优选','普通','不建议作范文'].includes(status)) throw new Error('引用状态无效');
  const limits:Record<string,number>={sequence:80,primary_type:100,secondary_type:100,template_id:100,brand_exposure:1000,quality_issues:3000,improvements:3000};
  for(const [key,limit]of Object.entries(limits))if(get(key).length>limit)throw new Error(`${aliases[key]?.[0] || key}超出长度限制`);
  const tags=[...new Set(get('tags').split(/[,，、;；]/).map(t=>t.trim()).filter(Boolean))];
  if(tags.length>30 || tags.join(',').length>1900)throw new Error('标签最多30项，合计最多1900字');
  return { sequence:get('sequence'), title:get('title'), original_text:get('original_text'), primary_type:get('primary_type'), secondary_type:get('secondary_type'), template_id:get('template_id'), brand_exposure:get('brand_exposure'), quality_issues:get('quality_issues'), improvements:get('improvements'), reference_status:status, tags };
}
export function parseJsonRecords(text:string):Record<string,unknown>[] {
  let value:unknown;try{value=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw new Error('JSON格式无效，请检查括号、引号与逗号');}
  const rows=Array.isArray(value)?value:typeof value==='object' && value!==null && 'scripts' in value?value.scripts:undefined;
  if(!Array.isArray(rows))throw new Error('JSON须为数组或 {scripts:[...]}');
  if(!rows.length)throw new Error('JSON没有稿件记录');
  if(rows.length>500)throw new Error('单次最多500篇');
  return rows.map(row=>typeof row==='object' && row!==null && !Array.isArray(row)?row as Record<string,unknown>:{title:'',original_text:''});
}
export function isDuplicateRecord(value:Pick<TablesInsert<'script_knowledge'>,'sequence'|'title'>, existing:Pick<TablesInsert<'script_knowledge'>,'sequence'|'title'>[]) {
  const clean=(v:string|undefined)=>v?.trim().toLowerCase() || '';
  return existing.some(r=>clean(r.title)===clean(value.title) || (!!clean(value.sequence) && clean(r.sequence)===clean(value.sequence)));
}
export type ImportPreview = { index:number; selected:boolean; value:TablesInsert<'script_knowledge'>|null; error:string; duplicate:boolean };
export function previewRecords(records:Record<string,unknown>[],existing:TablesInsert<'script_knowledge'>[]):ImportPreview[]{
  const seen=[...existing];
  return records.map((row,index)=>{try{const value=normalizeRecord(row);const duplicate=isDuplicateRecord(value,seen);seen.push(value);return {index,selected:!duplicate,value,error:'',duplicate};}catch(error){return {index,selected:false,value:null,error:error instanceof Error?error.message:'字段无效',duplicate:false};}});
}
export async function importRows(file: File): Promise<Record<string, unknown>[]> {
  validateDocument(file);
  if (/\.json$/i.test(file.name)) return parseJsonRecords(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    const rows = await readSheet(file, 1);
    const headers = rows.shift()?.map(String) ?? [];
    const records=rows.filter(r=>r.some(v=>v!==null && v!==''));
    if(records.length>500)throw new Error('单次最多500篇');
    return records.map(r=>Object.fromEntries(headers.map((h,i)=>[h,r[i] ?? ''])));
  }
  if (/\.csv$/i.test(file.name)) {
    const parsed = Papa.parse<Record<string, unknown>>(await file.text(), { header:true, skipEmptyLines:true });
    if (parsed.errors.length) throw new Error('CSV解析失败：'+parsed.errors[0]?.message);
    if(parsed.data.length>500) throw new Error('单次最多500篇');
    return parsed.data;
  }
  return [{ title:file.name.replace(/\.[^.]+$/, ''), original_text:await extractText(file) }];
}
export async function downloadDocx(title: string, parts: string[]) {
  const { Document, Packer, Paragraph } = await import('docx');
  const doc = new Document({ sections:[{ properties:{ page:{ size:{width:11906,height:16838}, margin:{top:1134,bottom:1134,left:1134,right:1134} } }, children:parts.flatMap(p=>p.split('\n').map(text=>new Paragraph({text}))) }] });
  const url = URL.createObjectURL(await Packer.toBlob(doc));
  const a=document.createElement('a'); a.href=url; a.download=`${title || '脚本'}.docx`; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000);
}