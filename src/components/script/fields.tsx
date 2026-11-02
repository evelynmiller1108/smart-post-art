import type { ReactNode } from 'react';
export const fieldClass='w-full rounded-md border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/20';
export function ScriptField({label,children}:{label:string;children:ReactNode}){return <label className="grid gap-1.5 text-sm font-semibold">{label}{children}</label>;}