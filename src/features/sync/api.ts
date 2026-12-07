import type { EventRecord } from '@/features/events/types';
import type { Backend, PresenceLink, PresenceWatch, SpaceWatch, Unsubscribe } from './backend/types';
import { backend } from './client';

export type { Member } from './backend/types';

type Async<K extends keyof Backend> = Backend[K] extends (...args: infer A) => Promise<infer R> ? (...args: A) => Promise<R> : never;

const forward =
  <K extends keyof Backend>(name: K): Async<K> =>
  (async (...args: unknown[]) => {
    const b = await backend();
    return (b[name] as (...a: unknown[]) => unknown)(...args);
  }) as Async<K>;

/** Starts listening once the backend is known; stopping early cancels it. */
function later(start: (b: Backend) => Unsubscribe, onFail?: () => void): Unsubscribe {
  let stop: Unsubscribe | null = null;
  let cancelled = false;
  backend().then(
    (b) => {
      if (!cancelled) stop = start(b);
    },
    () => onFail?.(),
  );
  return () => {
    cancelled = true;
    stop?.();
  };
}

/** The sync server, whichever one this build talks to. */
export const api = {
  createSpace: forward('createSpace'),
  createInvite: forward('createInvite'),
  joinSpace: forward('joinSpace'),
  markRead: forward('markRead'),
  removePartner: forward('removePartner'),
  leaveSpace: forward('leaveSpace'),
  unreadTotal: forward('unreadTotal'),
  members: forward('members'),
  pullEvents: forward('pullEvents') as (spaceId: string, afterSeq: number) => Promise<EventRecord[]>,
  pushEvents: forward('pushEvents') as (records: EventRecord[]) => Promise<EventRecord[]>,
  registerPush: forward('registerPush'),
  unregisterPush: forward('unregisterPush'),
  notify: forward('notify'),
  uploadFile: forward('uploadFile'),
  downloadFile: forward('downloadFile'),
  removeFiles: forward('removeFiles'),
  listFiles: forward('listFiles'),

  watchSpace: (spaceId: string, watch: SpaceWatch): Unsubscribe =>
    later((b) => b.watchSpace(spaceId, watch), () => watch.onState(false)),

  watchUnread: (onChange: () => void): Unsubscribe => later((b) => b.watchUnread(onChange)),

  presence(topic: string, me: string, watch: PresenceWatch): PresenceLink {
    let link: PresenceLink | null = null;
    const stop = later((b) => {
      link = b.presence(topic, me, watch);
      return link.stop;
    });
    return { typing: (on) => link?.typing(on), stop };
  },
};
