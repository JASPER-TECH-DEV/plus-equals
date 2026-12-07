import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { useOpenSpace } from '@/features/vault/session';
import { backendConfigured } from './client';
import { Presence, PresenceState } from './presence';

const OFFLINE: PresenceState = { online: false, typing: false };
const idle = () => () => undefined;
const offline = () => OFFLINE;

/** Partner presence for the open space, plus a way to say "I'm typing". */
export function usePresenceChannel(me: string | null) {
  const space = useOpenSpace();
  const presence = useMemo(
    () => (backendConfigured && me ? new Presence(space.id, space.keyring, me) : null),
    [space.id, space.keyring, me],
  );

  useEffect(() => {
    presence?.start();
    return () => presence?.stop();
  }, [presence]);

  const state = useSyncExternalStore(presence?.subscribe ?? idle, presence?.getState ?? offline);
  return { ...state, presence };
}
