import { lazy, Suspense } from 'react';
import { ClientOnly, createFileRoute } from '@tanstack/react-router';

const FlowchartEditor = lazy(() => import('@/components/flowchart/editor'));
export const Route = createFileRoute('/flowchart')({
  head: () => ({ meta: [
    { title: 'AI 智能流程图 · Smart Post Art' },
    { name: 'description', content: '将中文流程内容转换为可编辑流程图，支持自动布局、专业编辑及高清 PNG 与矢量 SVG 下载。' },
    { property: 'og:title', content: 'AI 智能流程图 · Smart Post Art' },
    { property: 'og:description', content: '本地文本生成流程图，极速生成与专业编辑自由切换。' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: FlowchartPage,
});
function FlowchartPage() {
  return <ClientOnly fallback={<Loading />}><Suspense fallback={<Loading />}><FlowchartEditor /></Suspense></ClientOnly>;
}
function Loading() { return <div className="flex min-h-screen items-center justify-center bg-card text-muted-foreground">正在打开流程图工作台…</div>; }