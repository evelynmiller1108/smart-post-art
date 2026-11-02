import { Link } from '@tanstack/react-router';
import { Image, Smartphone, Workflow, FileText, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function ModuleNav({ active }: { active: 'cover' | 'bg' | 'flow' | 'script' | 'library' }) {
  return <nav aria-label="创作工具" className="flex flex-wrap items-center gap-1">
    <Button asChild variant={active === 'script' ? 'secondary' : 'ghost'} size="sm"><Link to="/script"><FileText />AI脚本生成</Link></Button>
    <Button asChild variant={active === 'library' ? 'secondary' : 'ghost'} size="sm"><Link to="/script-library"><BookOpen />脚本知识库</Link></Button>
    <Button asChild variant={active === 'cover' ? 'secondary' : 'ghost'} size="sm"><Link to="/"><Image />AI 封面生成器</Link></Button>
    <Button asChild variant={active === 'bg' ? 'secondary' : 'ghost'} size="sm"><Link to="/background"><Smartphone />AI 背景图生成器</Link></Button>
    <Button asChild variant={active === 'flow' ? 'secondary' : 'ghost'} size="sm"><Link to="/flowchart"><Workflow />AI 智能流程图</Link></Button>
  </nav>;
}
