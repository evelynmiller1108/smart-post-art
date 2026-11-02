import { createFileRoute } from '@tanstack/react-router';
import { SiteHeader } from '@/components/site-header';
import { ScriptLibrary } from '@/components/script/library';
import { moduleHead } from '@/lib/site';
import { useScriptAuth } from '@/lib/script/auth';
export const Route=createFileRoute('/script-library')({head:()=>moduleHead('脚本知识库','私密历史稿件管理、真实文档导入与18种叙事模板。'),component:LibraryPage});
function LibraryPage(){const {userId}=useScriptAuth();return <div className="min-h-screen bg-background"><SiteHeader active="library"/><main className="mx-auto max-w-[1480px] px-5 py-8 lg:px-8"><ScriptLibrary key={userId ?? 'anonymous'}/></main></div>;}