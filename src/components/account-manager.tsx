import { useState } from 'react';
import { Plus, Pencil, Trash2, X, Check } from 'lucide-react';
import { Button } from './ui/button';
import { accountOptions, saveAccount, deleteAccount, saveCategory, deleteCategory, type AccountSettings } from '@/lib/custom-accounts';

const field = 'w-full rounded-lg border border-input bg-card px-3 py-2 text-sm';
export function AccountManager({ settings, account, category, onChange, onSelect }: {
  settings: AccountSettings; account: string; category: string;
  onChange: (s: AccountSettings) => void; onSelect: (a: string, c: string) => void;
}) {
  const selected = accountOptions(settings).find(a => a.name === account);
  const custom = settings.accounts.find(a => a.name === account);
  const [mode, setMode] = useState<'account' | 'category' | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [logo, setLogo] = useState('');
  const [error, setError] = useState('');
  function open(kind: 'account' | 'category', edit = false) {
    setMode(kind); setEditing(edit); setError('');
    setName(edit ? kind === 'account' ? account : category : '');
    setDescription(edit ? custom?.styleDescription ?? '' : ''); setLogo(edit ? custom?.logo ?? '' : '');
  }
  function submit() {
    try {
      if (mode === 'account') {
        const a = { id: editing && custom ? custom.id : `custom-${crypto.randomUUID()}`, name, styleDescription: description, ...(logo ? { logo } : {}) };
        const next = saveAccount(settings, a); onChange(next); onSelect(name.trim(), editing ? category : '');
      } else if (selected) {
        onChange(saveCategory(settings, selected.id, name, editing ? category : undefined)); onSelect(account, name.trim());
      }
      setMode(null);
    } catch (e) { setError((e as Error).message); }
  }
  async function upload(file?: File) {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 1024 * 1024) { setError('Logo仅支持PNG/JPEG/WebP，最多1MB'); return; }
    const reader = new FileReader(); reader.onload = () => { setLogo(String(reader.result)); setError(''); }; reader.onerror = () => setError('Logo读取失败'); reader.readAsDataURL(file);
  }
  const userCategory = Boolean(selected && settings.categories[selected.id]?.includes(category));
  return <div className="mt-3 space-y-3">
    <div className="flex flex-wrap gap-2">
      <Button type="button" size="sm" variant="outline" disabled={mode !== null} onClick={() => open('account')}><Plus />新增账号</Button>
      {custom && <><Button type="button" size="sm" variant="ghost" onClick={() => open('account', true)}><Pencil />编辑账号</Button><Button type="button" size="sm" variant="ghost" onClick={() => { if (window.confirm(`删除自定义账号「${account}」及其栏目？`)) { onChange(deleteAccount(settings, custom.id)); onSelect('', ''); } }}><Trash2 />删除账号</Button></>}
      <Button type="button" size="sm" variant="outline" disabled={!selected || mode !== null} onClick={() => open('category')}><Plus />新增栏目</Button>
      {userCategory && selected && <><Button type="button" size="sm" variant="ghost" onClick={() => open('category', true)}><Pencil />修改栏目</Button><Button type="button" size="sm" variant="ghost" onClick={() => { if (window.confirm(`删除用户新增栏目「${category}」？`)) { onChange(deleteCategory(settings, selected.id, category)); onSelect(account, ''); } }}><Trash2 />删除栏目</Button></>}
    </div>
    <p className="text-xs text-muted-foreground">自定义账号、栏目和风格仅保存在当前浏览器。系统账号与预置栏目不可删除。</p>
    {custom && <p className="text-xs text-muted-foreground">此账号使用通用封面规范与自定义风格，未接入独立Skill。{custom.logo && '已保存账号Logo。'}</p>}
    {mode && <div className="space-y-3 border-t border-border pt-4">
      <div className="flex items-center justify-between"><h4 className="text-sm font-bold">{editing ? '修改' : '新增'}自定义{mode === 'account' ? '账号' : '栏目'}</h4><Button size="icon" variant="ghost" aria-label="关闭账号设置" onClick={() => setMode(null)}><X /></Button></div>
      <label className="block text-sm">{mode === 'account' ? '账号名称' : '栏目名称'}<input aria-label={mode === 'account' ? '自定义账号名称' : '自定义栏目名称'} className={`${field} mt-1`} maxLength={40} value={name} onChange={e => setName(e.target.value)} /></label>
      {mode === 'account' && <>
        <label className="block text-sm">账号风格说明（可选）<textarea aria-label="账号风格说明" className={`${field} mt-1 min-h-20`} maxLength={1000} value={description} onChange={e => setDescription(e.target.value)} placeholder="例如：清爽绿色、粗黑标题、真实摄影人物" /></label>
        <label className="block text-sm">账号Logo（可选，最多1MB）<input aria-label="自定义账号Logo" type="file" accept="image/png,image/jpeg,image/webp" className="mt-2 block w-full text-xs" onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {logo && <div className="flex items-center gap-2"><img src={logo} alt="自定义账号Logo" className="size-14 object-contain" /><Button size="sm" variant="ghost" onClick={() => setLogo('')}><Trash2 />移除Logo</Button></div>}
      </>}
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      <Button type="button" size="sm" onClick={submit}><Check />保存{mode === 'account' ? '账号' : '栏目'}</Button>
    </div>}
  </div>;
}