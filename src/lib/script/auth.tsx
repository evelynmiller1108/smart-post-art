import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
type AuthState = { userId: string | null; ready: boolean };
const AuthContext = createContext<AuthState>({ userId: null, ready: false });
export function ScriptAuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ userId: null, ready: false });
  const router = useRouter();
  const queries = useQueryClient();
  useEffect(() => {
    let active = true, revision = 0;
    async function validate() {
      const current = ++revision;
      try {
        const { data } = await supabase.auth.getUser();
        if (active && current === revision) setState({ userId: data.user?.id ?? null, ready: true });
      } catch { if (active && current === revision) setState({ userId: null, ready: true }); }
    }
    const { data } = supabase.auth.onAuthStateChange(event => {
      if (!['SIGNED_IN', 'SIGNED_OUT', 'USER_UPDATED'].includes(event)) return;
      if (event === 'SIGNED_OUT') {
        revision++; setState({ userId: null, ready: true });
        void queries.cancelQueries().then(() => queries.clear());
      } else { setTimeout(() => { void validate(); }, 0); void queries.invalidateQueries(); }
      void router.invalidate();
    });
    void validate();
    const focus = () => { void validate(); };
    window.addEventListener('focus', focus);
    return () => { active = false; revision++; data.subscription.unsubscribe(); window.removeEventListener('focus', focus); };
  }, [router, queries]);
  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
export const useScriptAuth = () => useContext(AuthContext);
export function ScriptAccountButton() {
  const { userId, ready } = useScriptAuth();
  const queries = useQueryClient(); const navigate = useNavigate();
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  async function logout() {
    setBusy(true); setError('');
    try {
      await queries.cancelQueries(); queries.clear();
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      await navigate({ to: '/auth', replace: true });
    } catch { setError('退出失败，请重试'); } finally { setBusy(false); }
  }
  if (!ready) return <Button variant="outline" disabled>确认登录状态…</Button>;
  return <div className="flex flex-wrap items-center gap-2">{userId ? <Button variant="outline" disabled={busy} onClick={logout}>{busy ? '退出中…' : '退出登录'}</Button> : <Button asChild variant="outline"><Link to="/auth">登录 / 注册</Link></Button>}{error && <span role="alert" className="text-sm text-destructive">{error}</span>}</div>;
}