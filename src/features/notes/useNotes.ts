import { useCallback } from 'react';
import type { NoteItem } from '@/features/events/projection';
import { useSpaceData } from '@/features/events/SpaceDataProvider';

export type NoteDraft = Pick<NoteItem, 'id' | 'title' | 'body'>;

export function useNotes() {
  const { state, ready, emit } = useSpaceData();

  const save = useCallback((note: NoteDraft) => emit({ t: 'note.put', id: note.id, title: note.title, body: note.body }), [emit]);
  const remove = useCallback((id: string) => emit({ t: 'note.del', id }), [emit]);

  return { notes: ready ? state.notes : null, save, remove };
}
