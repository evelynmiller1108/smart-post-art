import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
const db=vi.hoisted(()=>({rows:[] as Record<string,unknown>[],insert:vi.fn()}));
vi.mock('@/lib/script/auth',()=>({useScriptAuth:()=>({userId:'owner-test',ready:true}),ScriptAccountButton:()=>null}));
vi.mock('@tanstack/react-router',()=>({Link:({children}:{children:React.ReactNode})=><span>{children}</span>}));
vi.mock('@/integrations/supabase/client',()=>({supabase:{from:(table:string)=>({select:()=>({order:async()=>({data:table==='script_knowledge'?db.rows:[],error:null}),then:(resolve:(value:unknown)=>void)=>Promise.resolve({data:db.rows,error:null}).then(resolve)}),insert:db.insert})}}));
import { ScriptLibrary } from '@/components/script/library';
afterEach(()=>{cleanup();db.rows=[];vi.clearAllMocks();});
describe('登录后JSON导入操作',()=>{
  it('先预览、不立即写入；选择优选后准确显示成功失败重复计数',async()=>{
    db.rows=[{id:'old',sequence:'1',title:'已存在稿',original_text:'原文',tags:[]}];
    db.insert.mockImplementation(async(value:Record<string,unknown>)=>{db.rows.push({...value,id:'new',tags:value['tags'] || []});return {error:null};});
    render(<ScriptLibrary/>);
    const records={scripts:[{id:1,title:'已存在稿',originalScript:'已有全文'},{id:2,title:'新原稿',originalScript:'用户真实全文',qualitySuggestions:'补充实测证据'},{id:3,title:'缺少全文'}]};
    const text=JSON.stringify(records);const file=new File([text],'originals.json',{type:'application/json'});
    Object.defineProperty(file,'arrayBuffer',{value:async()=>new TextEncoder().encode(text).buffer});
    fireEvent.change(screen.getByLabelText('知识库导入文件'),{target:{files:[file]}});
    await screen.findByRole('dialog',{name:'导入预览'});
    expect(db.insert).not.toHaveBeenCalled();
    expect(screen.getByLabelText('选择第1篇')).toBeDisabled();
    expect(screen.getByLabelText('选择第3篇')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('第2篇引用状态'),{target:{value:'优选'}});
    fireEvent.click(screen.getByRole('button',{name:'确认导入'}));
    await waitFor(()=>expect(db.insert).toHaveBeenCalledWith(expect.objectContaining({owner_id:'owner-test',sequence:'2',title:'新原稿',original_text:'用户真实全文',reference_status:'优选',improvements:'补充实测证据'})));
    await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('成功1篇，失败1篇，重复跳过1篇'));
    expect(screen.getByRole('heading',{name:'2 · 新原稿'})).toBeInTheDocument();
  });
});