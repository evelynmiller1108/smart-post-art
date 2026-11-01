import { lazy, Suspense } from 'react';
import { moduleHead } from '@/lib/site';
import { ClientOnly, createFileRoute } from '@tanstack/react-router';

const FlowchartEditor = lazy(() => import('@/components/flowchart/editor'));
export const Route = createFileRoute('/flowchart')({
  head: () => moduleHead('AI智能流程图', 'GPT直接将中文段落绘制为流程图图片并下载JPG，也可使用结构化流程图专业编辑、自动布局和PNG/SVG导出。'),
  component: FlowchartPage,
});
function FlowchartPage() {
  return <ClientOnly fallback={<Loading />}><Suspense fallback={<Loading />}><FlowchartEditor /></Suspense></ClientOnly>;
}
function Loading() { return <div className="flex min-h-screen items-center justify-center bg-card text-muted-foreground">正在打开流程图工作台…</div>; }