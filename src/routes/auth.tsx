import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { useState, type FormEvent } from 'react';
import { SiteHeader } from '@/components/site-header';
import { Button } from '@/components/ui/button';
import { moduleHead } from '@/lib/site';
import { supabase } from '@/integrations/supabase/client';
import { ScriptAccountButton, useScriptAuth } from '@/lib/script/auth';
import { ScriptField, fieldClass } from '@/components/script/fields';
export const Route=createFileRoute('/auth')({head:()=>moduleHead('邮箱登录与注册','邮箱密码登录脚本工作台，私密稿件仅所属用户可见。'),component:AccountSetup});
function AccountSetup(){
  const {userId}=useScriptAuth(); const navigate=useNavigate();
  const [mode,setMode]=useState<'login'|'signup'>('login'); const [email,setEmail]=useState(''); const [password,setPassword]=useState(''); const [busy,setBusy]=useState(false); const [notice,setNotice]=useState('');
  async function submit(event:FormEvent){event.preventDefault();setBusy(true);setNotice('');
    try{
      const result=mode==='signup'?await supabase.auth.signUp({email:email.trim(),password,options:{emailRedirectTo:window.location.origin+'/auth'}}):await supabase.auth.signInWithPassword({email:email.trim(),password});
      if(result.error){const code=result.error.code;setNotice(code==='email_not_confirmed'?'请先点击邮箱中的验证链接，再登录':code==='invalid_credentials'?'邮箱或密码不正确':code==='user_already_exists'?'此邮箱已注册，请登录':code==='weak_password'?'密码强度不足，请使用未泄露的更强密码':/email.*not allowed|email.*invalid/i.test(result.error.message)?'请填写真实可接收验证邮件的邮箱，不支持示例或拼错的邮箱域名':result.error.status===429?'操作过于频繁，请稍后重试':'登录或注册失败，请检查邮箱、密码或稍后重试');return;}
      setPassword('');
      if(mode==='signup' && !result.data.session){setNotice('注册申请已提交。请查收验证邮件，确认邮箱后再登录；若已有账号，请直接登录。');return;}
      await navigate({to:'/script'});
    }catch{setNotice('无法连接登录服务，请稍后重试');}finally{setBusy(false);}
  }
  return <div className="min-h-screen bg-background"><SiteHeader active="script"/><main className="mx-auto max-w-md px-5 py-16"><h2 className="text-2xl font-black">{userId?'已登录脚本工作台':mode==='login'?'邮箱登录':'创建脚本账号'}</h2>{userId?<div className="mt-6 space-y-4"><ScriptAccountButton/><Button asChild><Link to="/script">进入脚本工作台</Link></Button></div>:<><div className="mt-6 flex gap-2"><Button variant={mode==='login'?'secondary':'ghost'} onClick={()=>{setMode('login');setNotice('');}}>登录</Button><Button variant={mode==='signup'?'secondary':'ghost'} onClick={()=>{setMode('signup');setNotice('');}}>注册</Button></div><form className="mt-6 space-y-5" onSubmit={submit}><ScriptField label="邮箱"><input aria-label="邮箱" type="email" autoComplete="email" required maxLength={254} className={fieldClass} value={email} onChange={e=>setEmail(e.target.value)}/></ScriptField><ScriptField label="密码"><input aria-label="密码" type="password" autoComplete={mode==='login'?'current-password':'new-password'} required minLength={8} maxLength={128} className={fieldClass} value={password} onChange={e=>setPassword(e.target.value)}/></ScriptField><p className="text-xs text-muted-foreground">密码至少8位；注册后需验证邮箱。无需昵称或头像。</p><Button type="submit" className="w-full" disabled={busy}>{busy?'提交中…':mode==='login'?'登录工作台':'注册并发送验证邮件'}</Button></form></>}{notice && <p role="status" className="mt-5 border-l-2 border-primary bg-muted p-4 text-sm">{notice}</p>}<Button asChild variant="ghost" className="mt-6"><Link to="/script-library">查看公开叙事模板</Link></Button></main></div>;
}