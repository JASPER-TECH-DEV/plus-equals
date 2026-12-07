import { createContext, ReactNode, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { useOpenSpace } from '@/features/vault/session';
import { emptySpaceState, project, SpaceState } from './projection';
import { SpaceRepository } from './repository';
import type { Payload, SpaceEvent } from './types';

type SpaceData = {
  state: SpaceState;
  events: SpaceEvent[];
  ready: boolean;
  emit: (payload: Payload) => Promise<void>;
};

const SpaceDataContext = createContext<SpaceData | null>(null);

export function SpaceDataProvider({ children }: { children: ReactNode }) {
  const space = useOpenSpace();
  const repo = useMemo(() => new SpaceRepository(space.id, space.keyring), [space.id, space.keyring]);

  useEffect(() => {
    repo.start();
    return () => repo.stop();
  }, [repo]);

  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    repo.emit({ t: 'open' }).catch(() => undefined);
  }, [repo]);

  const { events, ready } = useSyncExternalStore(repo.subscribe, repo.getSnapshot);
  const state = useMemo(() => (ready ? project(events) : emptySpaceState), [events, ready]);

  const value = useMemo<SpaceData>(
    () => ({ state, events, ready, emit: (payload) => repo.emit(payload) }),
    [state, events, ready, repo],
  );
  return <SpaceDataContext.Provider value={value}>{children}</SpaceDataContext.Provider>;
}

export function useSpaceData(): SpaceData {
  const ctx = useContext(SpaceDataContext);
  if (!ctx) throw new Error('useSpaceData must be used inside SpaceDataProvider');
  return ctx;
}
