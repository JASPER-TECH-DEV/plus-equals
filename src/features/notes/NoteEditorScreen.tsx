import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useOpenSpace } from '@/features/vault/session';
import { newId } from '@/features/vault/vault';
import { useTheme } from '@/shared/theme';
import { formatWhen } from '@/shared/time';
import { IconButton } from '@/shared/ui';
import { NoteDraft, useNotes } from './useNotes';

const AUTOSAVE_MS = 1200;

type Note = NoteDraft & { updatedAt: number };

const blank = (id: string): Note => ({ id, title: '', body: '', updatedAt: Date.now() });

export function NoteEditorScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const space = useOpenSpace();
  const { notes, save, remove } = useNotes();
  const router = useRouter();
  const t = useTheme();
  const isNew = params.id === 'new';
  const [id] = useState(() => (isNew ? newId() : params.id));
  const [note, setNote] = useState<Note | null>(isNew ? blank(id) : null);
  const [armed, setArmed] = useState(false);
  const dirty = useRef(false);
  const stored = useRef(false);
  const latest = useRef<Note | null>(note);

  useEffect(() => {
    if (!notes || note) return;
    const found = notes.find((n) => n.id === id);
    stored.current = !!found;
    latest.current = found ? { id, title: found.title, body: found.body, updatedAt: found.updatedAt } : blank(id);
    setNote(latest.current);
  }, [notes, note, id]);

  const flush = useCallback(async () => {
    const n = latest.current;
    if (!n || !dirty.current) return;
    dirty.current = false;
    if (!n.title.trim() && !n.body.trim()) {
      if (stored.current) await remove(n.id);
      stored.current = false;
    } else {
      await save(n);
      stored.current = true;
    }
  }, [save, remove]);

  useEffect(() => {
    if (!note || !dirty.current) return;
    const timer = setTimeout(flush, AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [note, flush]);

  useEffect(
    () => () => {
      flush();
    },
    [flush],
  );

  if (!note) return <SafeAreaView style={[styles.root, { backgroundColor: t.bg }]} />;

  const edit = (patch: Partial<Note>) => {
    const next = { ...note, ...patch, updatedAt: Date.now() };
    dirty.current = true;
    latest.current = next;
    setNote(next);
  };

  async function onDelete() {
    if (!armed) return setArmed(true);
    dirty.current = false;
    if (stored.current) await remove(id);
    stored.current = false;
    router.back();
  }

  const accent = space.meta.accent;
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: t.bg }]}>
      <View style={styles.bar}>
        <Pressable onPress={() => router.back()} style={styles.back} accessibilityRole="button" accessibilityLabel="Back to notes">
          <Ionicons name="chevron-back" size={24} color={accent} />
          <Text style={[styles.backText, { color: accent }]}>Notes</Text>
        </Pressable>
        {armed ? (
          <Pressable onPress={onDelete} style={[styles.confirm, { backgroundColor: t.danger }]} accessibilityRole="button">
            <Text style={styles.confirmText}>Tap to delete</Text>
          </Pressable>
        ) : (
          <IconButton name="trash-outline" label="Delete note" onPress={onDelete} />
        )}
      </View>
      <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <TextInput
          value={note.title}
          onChangeText={(title) => edit({ title })}
          placeholder="Title"
          placeholderTextColor={t.mut}
          style={[styles.title, { color: t.ink }]}
          autoFocus={isNew}
          accessibilityLabel="Title"
        />
        <TextInput
          value={note.body}
          onChangeText={(body) => edit({ body })}
          placeholder="Write something"
          placeholderTextColor={t.mut}
          multiline
          textAlignVertical="top"
          style={[styles.text, { color: t.ink }]}
          accessibilityLabel="Note"
        />
        <Text style={[styles.meta, { color: t.mut }]}>Edited {formatWhen(note.updatedAt)}</Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4 },
  back: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingRight: 8 },
  backText: { fontSize: 17, fontWeight: '600' },
  confirm: { borderRadius: 12, paddingHorizontal: 14, minHeight: 40, justifyContent: 'center' },
  confirmText: { color: '#fff', fontWeight: '600' },
  body: { flex: 1, paddingHorizontal: 20 },
  title: { fontSize: 26, fontWeight: '700', paddingVertical: 8 },
  text: { flex: 1, fontSize: 17, lineHeight: 25, paddingVertical: 6 },
  meta: { fontSize: 12, paddingVertical: 10 },
});
