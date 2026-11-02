import { createFileRoute, Link } from '@tanstack/react-router';
import { SiteHeader } from '@/components/site-header';
import { Button } from '@/components/ui/button';
import { moduleHead } from '@/lib/site';
export const Route=createFileRoute('/auth')({head:()=>moduleHead('脚本账号设置','脚本与知识库登录设置，私密稿件默认禁止匿名访问。'),component:AccountSetup});
function AccountSetup(){return <div className="min-h-screen bg-background"><SiteHeader active="script"/><main className="mx-auto max-w-xl px-5 py-16"><h2 className="text-2xl font-black">脚本账号设置</h2><p className="mt-5 leading-7">登录设置待确认：是否需要保存昵称、头像或其他个人资料？</p><p className="mt-3 text-sm leading-6 text-muted-foreground">私密稿件权限已启用。在登录开通前，草稿和知识库保持锁定，不允许匿名阅读或修改。</p><Button asChild variant="outline" className="mt-6"><Link to="/script">返回脚本</Link></Button></main></div>;}