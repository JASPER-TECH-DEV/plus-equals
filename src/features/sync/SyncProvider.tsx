import { createContext, ReactNode, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useOpenSpace } from '@/features/vault/session';
import { SpaceSync, SyncStatus } from './SpaceSync';

type Sync = SyncStatus & {
  partner: { userId: string; readSeq: number } | null;
  /** How far this device has read, by server sequence. */
  readSeq: number;
  markRead: (seq: number) => void;
  engine: SpaceSync;
};

const SyncContext = createContext<Sync | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const space = useOpenSpace();
  const engine = useMemo(() => new SpaceSync(space.id), [space.id]);

  useEffect(() => {
    engine.start();
    return () => engine.stop();
  }, [engine]);

  const status = useSyncExternalStore(engine.subscribe, engine.getStatus);

  const value = useMemo<Sync>(() => {
    const partner = status.members.find((m) => m.userId !== status.me) ?? null;
    const mine = status.members.find((m) => m.userId === status.me);
    return {
      ...status,
      partner,
      readSeq: mine?.readSeq ?? 0,
      engine,
      markRead: (seq) => {
        engine.markRead(seq).catch(() => undefined);
      },
    };
  }, [status, engine]);

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

export function useSync(): Sync {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside SyncProvider');
  return ctx;
}
