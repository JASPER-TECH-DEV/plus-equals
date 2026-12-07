import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import type { Keyring, SpaceMeta, Unlocked } from './types';

type Session = {
  space: Unlocked | null;
  /** A new code on its way to the create screen. Memory only. */
  pendingCode: string | null;
  open: (space: Unlocked) => void;
  lock: () => void;
  setPendingCode: (code: string | null) => void;
  setMeta: (meta: SpaceMeta) => void;
  setKeyring: (keyring: Keyring) => void;
};

const SessionContext = createContext<Session | null>(null);

function wipe(space: Unlocked) {
  space.localKey.fill(0);
  for (const key of Object.values(space.keyring.keys)) key.fill(0);
}

/** Holds the unlocked space in memory only. Locking drops (and zeroes) its keys. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [space, setSpace] = useState<Unlocked | null>(null);
  const [pendingCode, setPendingCode] = useState<string | null>(null);

  const open = useCallback((next: Unlocked) => {
    setPendingCode(null);
    setSpace(next);
  }, []);

  const lock = useCallback(() => {
    setPendingCode(null);
    setSpace((current) => {
      if (current) setTimeout(() => wipe(current), 0);
      return null;
    });
  }, []);

  const setMeta = useCallback((meta: SpaceMeta) => setSpace((s) => (s ? { ...s, meta } : s)), []);
  const setKeyring = useCallback((keyring: Keyring) => setSpace((s) => (s ? { ...s, keyring } : s)), []);

  const value = useMemo(
    () => ({ space, pendingCode, open, lock, setPendingCode, setMeta, setKeyring }),
    [space, pendingCode, open, lock, setMeta, setKeyring],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Session {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

/** For screens that only render while a space is open. */
export function useOpenSpace(): Unlocked {
  const { space } = useSession();
  if (!space) throw new Error('No open space');
  return space;
}
