import { useCallback, useMemo } from 'react';
import { useSpaceData } from '@/features/events/SpaceDataProvider';
import type { MediaRef } from '@/features/events/types';
import { removeMedia } from '@/features/media/media';
import { useOpenSpace } from '@/features/vault/session';
import { newId } from '@/features/vault/vault';

export type FileEntry = { id: string; media: MediaRef; at: number; mine: boolean; fromChat: boolean };

/** Documents added to the space and files sent in chat, newest first. */
export function useFiles() {
  const { state, ready, emit } = useSpaceData();
  const space = useOpenSpace();

  const files = useMemo<FileEntry[]>(() => {
    const stored = state.files.map((f) => ({ id: f.id, media: f.media, at: f.at, mine: f.mine, fromChat: false }));
    const chat = state.messages
      .filter((m) => m.kind === 'file' && m.media && !m.deleted)
      .map((m) => ({ id: m.id, media: m.media!, at: m.at, mine: m.mine, fromChat: true }));
    return [...stored, ...chat].sort((a, b) => b.at - a.at);
  }, [state.files, state.messages]);

  const add = useCallback((media: MediaRef) => emit({ t: 'file.add', id: newId(), media }), [emit]);

  const canRemove = useCallback((entry: FileEntry) => !entry.fromChat || entry.mine, []);

  const remove = useCallback(
    async (entry: FileEntry) => {
      await emit(entry.fromChat ? { t: 'msg.del', id: entry.id } : { t: 'file.del', id: entry.id });
      await removeMedia(space.id, entry.media).catch(() => undefined);
    },
    [emit, space.id],
  );

  return { files: ready ? files : null, add, remove, canRemove };
}
