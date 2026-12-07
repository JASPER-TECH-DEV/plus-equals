// In-memory session. The unlocked space key lives only here, never on disk,
// and is dropped on lock().
import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import type { SpaceMeta, Unlocked } from './vault';

type Session = {
  space: Unlocked | null;
  /** A new code waiting for the "create space" screen. Memory only. */
  pendingCode: string | null;
  open: (u: Unlocked) => void;
  lock: () => void;
  setPendingCode: (code: string | null) => void;
  setMeta: (meta: SpaceMeta) => void;
};

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [space, setSpace] = useState<Unlocked | null>(null);
  const [pendingCode, setPendingCode] = useState<string | null>(null);

  const open = useCallback((u: Unlocked) => {
    setPendingCode(null);
    setSpace(u);
  }, []);
  const lock = useCallback(() => {
    setPendingCode(null);
    setSpace(null);
  }, []);
  const setMeta = useCallback((meta: SpaceMeta) => setSpace((s) => (s ? { ...s, meta } : s)), []);

  const value = useMemo(
    () => ({ space, pendingCode, open, lock, setPendingCode, setMeta }),
    [space, pendingCode, open, lock, setMeta],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): Session {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
}
