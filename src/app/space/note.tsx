// Note editor. Saves (encrypted) 400 ms after you stop typing and when you leave.
// A new note is only written once it has some text; emptied notes are removed.
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IconBtn } from '@/components/ui';
import { useSession } from '@/lib/session';
import { useTheme, when } from '@/lib/theme';
import { deleteNote, listNotes, newNoteId, Note, saveNote } from '@/lib/vault';

export default function NoteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { space } = useSession();
  const router = useRouter();
  const t = useTheme();
  const isNew = !id || id === 'new';
  const [note, setNote] = useState<Note | null>(() =>
    isNew ? { id: newNoteId(), title: '', body: '', updatedAt: Date.now() } : null,
  );
  const [armed, setArmed] = useState(false);
  const dirty = useRef(false);
  const stored = useRef(false); // exists on disk
  const latest = useRef<Note | null>(note);

  useEffect(() => {
    if (!space || isNew) return;
    let alive = true;
    listNotes(space).then((all) => {
      if (!alive) return;
      const n = all.find((x) => x.id === id) ?? { id, title: '', body: '', updatedAt: Date.now() };
      stored.current = all.some((x) => x.id === id);
      latest.current = n;
      setNote(n);
    });
    return () => { alive = false; };
  }, [id, isNew, space]);

  const flush = useCallback(async () => {
    const n = latest.current;
    if (!space || !n || !dirty.current) return;
    dirty.current = false;
    const empty = !n.title.trim() && !n.body.trim();
    if (empty) {
      if (stored.current) await deleteNote(space, n.id);
      stored.current = false;
    } else {
      await saveNote(space, n);
      stored.current = true;
    }
  }, [space]);

  // Debounced autosave.
  useEffect(() => {
    if (!note || !dirty.current) return;
    const h = setTimeout(flush, 400);
    return () => clearTimeout(h);
  }, [note, flush]);

  // Save on leave (back, lock, app switch).
  useEffect(() => () => { flush(); }, [flush]);

  if (!space || !note) return <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} />;

  const edit = (patch: Partial<Note>) => {
    const n = { ...note, ...patch, updatedAt: Date.now() };
    dirty.current = true;
    latest.current = n;
    setNote(n);
  };

  async function onDelete() {
    if (!armed) return setArmed(true);
    dirty.current = false;
    if (space && stored.current) await deleteNote(space, note!.id);
    stored.current = false;
    router.back();
  }

  const ac = space.meta.accent;
  return (
    <SafeAreaView style={[s.root, { backgroundColor: t.bg }]}>
      <View style={s.bar}>
        <Pressable onPress={() => router.back()} style={s.back} accessibilityRole="button" accessibilityLabel="Back to notes">
          <Ionicons name="chevron-back" size={24} color={ac} />
          <Text style={[s.backT, { color: ac }]}>Notes</Text>
        </Pressable>
        {armed ? (
          <Pressable onPress={onDelete} style={[s.confirm, { backgroundColor: t.danger }]} accessibilityRole="button">
            <Text style={s.confirmT}>Tap to delete</Text>
          </Pressable>
        ) : (
          <IconBtn name="trash-outline" label="Delete note" onPress={onDelete} />
        )}
      </View>
      <KeyboardAvoidingView style={s.body} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TextInput
          value={note.title}
          onChangeText={(v) => edit({ title: v })}
          placeholder="Title"
          placeholderTextColor={t.mut}
          style={[s.title, { color: t.ink }]}
          autoFocus={id === 'new'}
          accessibilityLabel="Title"
        />
        <TextInput
          value={note.body}
          onChangeText={(v) => edit({ body: v })}
          placeholder="Write something"
          placeholderTextColor={t.mut}
          multiline
          textAlignVertical="top"
          style={[s.text, { color: t.ink }]}
          accessibilityLabel="Note"
        />
        <Text style={[s.meta, { color: t.mut }]}>Edited {when(note.updatedAt)}</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 },
  back: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingRight: 8 },
  backT: { fontSize: 17, fontWeight: '600' },
  confirm: { borderRadius: 12, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  confirmT: { color: '#fff', fontWeight: '600' },
  body: { flex: 1, paddingHorizontal: 20 },
  title: { fontSize: 26, fontWeight: '700', paddingVertical: 8 },
  text: { flex: 1, fontSize: 17, lineHeight: 25, paddingVertical: 6 },
  meta: { fontSize: 12, paddingVertical: 10 },
});
