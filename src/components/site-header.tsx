import type { ReactNode } from 'react';
import { Sparkles } from 'lucide-react';
import { SITE_NAME } from '@/lib/site';
import { ModuleNav } from './module-nav';

export function SiteHeader({ active, children }: { active: 'cover' | 'bg' | 'flow' | 'script' | 'library'; children?: ReactNode }) {
  return <header className="sticky top-0 z-30 border-b border-border/70 bg-background/95 backdrop-blur-md">
    <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-3 px-5 py-3.5 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-gradient text-primary-foreground shadow-glow"><Sparkles size={21} /></div>
        <h1 className="text-base font-black leading-snug sm:text-[17px]">{SITE_NAME}</h1>
      </div>
      <ModuleNav active={active} />{children}
    </div>
  </header>;
}