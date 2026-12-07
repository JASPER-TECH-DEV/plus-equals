import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { useOpenSpace } from '@/features/vault/session';
import type { Note } from '@/features/vault/types';
import { deleteNote, listNotes, saveNote } from '@/features/vault/vault';

export function useNotes() {
  const space = useOpenSpace();
  const [notes, setNotes] = useState<Note[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      let alive = true;
      listNotes(space).then((n) => alive && setNotes(n));
      return () => {
        alive = false;
      };
    }, [space]),
  );

  const save = useCallback((note: Note) => saveNote(space, note), [space]);
  const remove = useCallback((id: string) => deleteNote(space, id), [space]);

  return { notes, save, remove };
}
