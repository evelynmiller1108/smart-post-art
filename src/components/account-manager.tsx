import { useState } from 'react';
import { Pencil, Trash2, X, Check, Lock } from 'lucide-react';
import { Button } from './ui/button';
import { accountOptions, saveAccount, deleteAccount, saveCategory, deleteCategory, type AccountSettings } from '@/lib/custom-accounts';

const field = 'w-full rounded-lg border border-input bg-card px-3 py-2 text-sm';
export type ManagerMode = { kind: 'account' | 'category'; edit?: string } | null;

/** 新增/编辑表单（账号或分类） */
export function AccountForm({ mode, settings, account, onChange, onSelect, onClose }: {
  mode: NonNullable<ManagerMode>; settings: AccountSettings; account: string;
  onChange: (s: AccountSettings) => void; onSelect: (a: string, c: string) => void; onClose: () => void;
}) {
  const selected = accountOptions(settings).find(a => a.name === account);
  const editAcc = mode.kind === 'account' && mode.edit ? settings.accounts.find(a => a.name === mode.edit) : undefined;
  const [name, setName] = useState(mode.edit ?? '');
  const [description, setDescription] = useState(editAcc?.styleDescription ?? '');
  const [error, setError] = useState('');
  function submit() {
    try {
      if (mode.kind === 'account') {
        const id = editAcc?.id ?? `custom-${crypto.randomUUID()}`;
        onChange(saveAccount(settings, { id, name, styleDescription: description }));
        onSelect(name.trim(), '');
      } else {
        if (!selected) throw new Error('请先选择账号');
        onChange(saveCategory(settings, selected.id, name, mode.edit)); onSelect(account, name.trim());
      }
      onClose();
    } catch (e) { setError((e as Error).message); }
  }
  const label = mode.kind === 'account' ? '账号' : '分类';
  return <div className="mt-3 space-y-3 rounded-xl border border-primary/25 bg-accent/40 p-4">
    <div className="flex items-center justify-between"><h4 className="text-sm font-bold">{mode.edit ? '修改' : '新增'}{label}{mode.kind === 'category' && selected ? `（${selected.name}）` : ''}</h4><Button size="icon" variant="ghost" aria-label="关闭" onClick={onClose}><X /></Button></div>
    <label className="block text-sm">{label}名称<input aria-label={`${label}名称`} className={`${field} mt-1`} maxLength={40} value={name} onChange={e => { setName(e.target.value); setError(''); }} onKeyDown={e => { if (e.key === 'Enter') submit(); }} autoFocus /></label>
    {mode.kind === 'account' && <label className="block text-sm">账号风格说明（可选）<textarea aria-label="账号风格说明" className={`${field} mt-1 min-h-20`} maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} placeholder="例如：清爽绿色、粗黑标题、真实摄影人物" /></label>}
    {mode.kind === 'account' && <p className="text-xs text-muted-foreground">自定义账号使用通用封面风格规则，不套用内置账号的专属Skill。</p>}
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    <Button type="button" size="sm" onClick={submit}><Check />保存{label}</Button>
  </div>;
}

/** 管理面板：列出全部账号与分类，内置项锁定不可删 */
export function AccountManagePanel({ settings, account, category, onChange, onSelect, onEdit, onClose }: {
  settings: AccountSettings; account: string; category: string;
  onChange: (s: AccountSettings) => void; onSelect: (a: string, c: string) => void; onEdit: (m: NonNullable<ManagerMode>, account: string) => void; onClose: () => void;
}) {
  const options = accountOptions(settings);
  return <div className="mt-3 space-y-3 rounded-xl border bg-muted/40 p-4">
    <div className="flex items-center justify-between"><h4 className="text-sm font-bold">管理账号与分类</h4><Button size="icon" variant="ghost" aria-label="关闭管理" onClick={onClose}><X /></Button></div>
    <p className="text-xs text-muted-foreground">自定义账号与分类仅保存在当前浏览器（清除浏览器数据会丢失）。内置账号和内置分类不可删除。</p>
    {options.map(a => <div key={a.id} className="rounded-lg border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-bold">{a.name}</span>
        <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">{a.builtin ? '内置·专属Skill' : '自定义·通用规则'}</span>
        {!a.builtin && <span className="ml-auto flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => onEdit({ kind: 'account', edit: a.name }, a.name)}><Pencil />改名</Button>
          <Button size="sm" variant="ghost" onClick={() => { if (window.confirm(`确定删除自定义账号「${a.name}」及其全部分类？`)) { onChange(deleteAccount(settings, a.id)); if (account === a.name) onSelect('', ''); } }}><Trash2 />删除</Button>
        </span>}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {a.presetCategories.map(c => <span key={c} className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground"><Lock size={10} />{c}</span>)}
        {(settings.categories[a.id] ?? []).map(c => <span key={c} className="inline-flex items-center gap-0.5 rounded-full border border-primary/30 bg-accent px-2 py-0.5 text-xs">
          {c}
          <Button type="button" variant="ghost" size="icon" aria-label={`修改分类${c}`} title={`修改分类${c}`} className="size-5 p-0.5" onClick={() => onEdit({ kind: 'category', edit: c }, a.name)}><Pencil size={11} /></Button>
          <Button type="button" variant="ghost" size="icon" aria-label={`删除分类${c}`} title={`删除分类${c}`} className="size-5 p-0.5" onClick={() => { if (window.confirm(`确定删除「${a.name}」的分类「${c}」？`)) { onChange(deleteCategory(settings, a.id, c)); if (account === a.name && category === c) onSelect(account, ''); } }}><Trash2 size={11} /></Button>
        </span>)}
        {a.categories.length === 0 && <span className="text-xs text-muted-foreground">暂无分类</span>}
      </div>
    </div>)}
  </div>;
}
