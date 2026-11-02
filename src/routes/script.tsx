import { createFileRoute } from '@tanstack/react-router';
import { SiteHeader } from '@/components/site-header';
import { ScriptWorkspace } from '@/components/script/workspace';
import { moduleHead } from '@/lib/site';
import { useScriptAuth } from '@/lib/script/auth';
export const Route=createFileRoute('/script')({head:()=>moduleHead('AI脚本生成','中文短视频脚本创作、三部分稿件编辑与私密草稿版本管理。'),component:ScriptPage});
function ScriptPage(){const {userId}=useScriptAuth();return <div className="min-h-screen bg-background"><SiteHeader active="script"/><main className="mx-auto max-w-[1480px] px-5 py-8 lg:px-8"><ScriptWorkspace key={userId ?? 'anonymous'}/></main></div>;}