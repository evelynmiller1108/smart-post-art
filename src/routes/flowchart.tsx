import { lazy, Suspense } from 'react';
import { ClientOnly, createFileRoute } from '@tanstack/react-router';

const FlowchartEditor = lazy(() => import('@/components/flowchart/editor'));
export const Route = createFileRoute('/flowchart')({
  head: () => ({ meta: [
    { title: 'AI 智能流程图 · Smart Post Art' },
    { name: 'description', content: 'GPT直接将中文段落绘制为流程图图片并下载 JPG，也可使用结构化流程图进行专业编辑、自动布局和 PNG/SVG 导出。' },
    { property: 'og:title', content: 'AI 智能流程图 · Smart Post Art' },
    { property: 'og:description', content: 'GPT直出流程图与结构化流程图自由切换，支持图片生成、专业编辑及 JPG、PNG、SVG 下载。' },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] }),
  component: FlowchartPage,
});
function FlowchartPage() {
  return <ClientOnly fallback={<Loading />}><Suspense fallback={<Loading />}><FlowchartEditor /></Suspense></ClientOnly>;
}
function Loading() { return <div className="flex min-h-screen items-center justify-center bg-card text-muted-foreground">正在打开流程图工作台…</div>; }