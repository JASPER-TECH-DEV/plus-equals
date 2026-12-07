import { useCallback, useMemo } from 'react';
import type { Message } from '@/features/events/projection';
import { useSpaceData } from '@/features/events/SpaceDataProvider';
import type { MediaRef } from '@/features/events/types';
import { removeMedia } from '@/features/media/media';
import { useOpenSpace } from '@/features/vault/session';
import { newId } from '@/features/vault/vault';

export type OutgoingMedia = { media: MediaRef; kind: 'photo' | 'voice' | 'file' };

/** Partner messages this device has not read yet. */
export function useUnreadMessages(readSeq: number): number {
  const { state } = useSpaceData();
  return useMemo(() => state.messages.filter((m) => !m.mine && !m.deleted && (m.seq ?? 0) > readSeq).length, [state.messages, readSeq]);
}

export function useChat() {
  const { state, events, emit, ready } = useSpaceData();
  const space = useOpenSpace();

  const byId = useMemo(() => new Map(state.messages.map((m) => [m.id, m])), [state.messages]);
  const latestSeq = useMemo(() => events.reduce((max, e) => Math.max(max, e.seq ?? 0), 0), [events]);

  const sendText = useCallback(
    (text: string, replyTo?: string) => emit({ t: 'msg', id: newId(), text: text.trim(), replyTo }),
    [emit],
  );

  const sendMedia = useCallback(
    ({ media, kind }: OutgoingMedia, text?: string, replyTo?: string) =>
      emit({ t: 'msg', id: newId(), media, kind, text: text?.trim() || undefined, replyTo }),
    [emit],
  );

  const remove = useCallback(
    async (message: Message) => {
      await emit({ t: 'msg.del', id: message.id });
      if (message.media) await removeMedia(space.id, message.media).catch(() => undefined);
    },
    [emit, space.id],
  );

  const edit = useCallback((message: Message, text: string) => emit({ t: 'msg.edit', id: message.id, text: text.trim() }), [emit]);

  const react = useCallback((message: Message, emoji: string | null) => emit({ t: 'msg.react', id: message.id, emoji }), [emit]);

  const find = useCallback((id: string): Message | undefined => byId.get(id), [byId]);

  return { messages: state.messages, ready, latestSeq, sendText, sendMedia, edit, react, remove, find };
}
