import { useCallback, useMemo } from 'react';
import { useSpaceData } from '@/features/events/SpaceDataProvider';
import type { MediaRef } from '@/features/events/types';
import { removeMedia } from '@/features/media/media';
import { useOpenSpace } from '@/features/vault/session';
import { newId } from '@/features/vault/vault';

export type GalleryItem = { id: string; media: MediaRef; at: number; mine: boolean; fromChat: boolean };

/** Photos added to the space and photos sent in chat, newest first. */
export function useGallery() {
  const { state, ready, emit } = useSpaceData();
  const space = useOpenSpace();

  const items = useMemo<GalleryItem[]>(() => {
    const album = state.photos.map((p) => ({ id: p.id, media: p.media, at: p.at, mine: p.mine, fromChat: false }));
    const chat = state.messages
      .filter((m) => m.kind === 'photo' && m.media && !m.deleted)
      .map((m) => ({ id: m.id, media: m.media!, at: m.at, mine: m.mine, fromChat: true }));
    return [...album, ...chat].sort((a, b) => b.at - a.at);
  }, [state.photos, state.messages]);

  const add = useCallback((media: MediaRef) => emit({ t: 'photo.add', id: newId(), media }), [emit]);

  /** Album photos can be removed by either partner; chat photos only by their sender. */
  const canRemove = useCallback((item: GalleryItem) => !item.fromChat || item.mine, []);

  const remove = useCallback(
    async (item: GalleryItem) => {
      await emit(item.fromChat ? { t: 'msg.del', id: item.id } : { t: 'photo.del', id: item.id });
      await removeMedia(space.id, item.media).catch(() => undefined);
    },
    [emit, space.id],
  );

  return { items: ready ? items : null, add, remove, canRemove };
}
