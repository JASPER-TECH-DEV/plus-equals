import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useOpenSpace } from '@/features/vault/session';
import type { NoteItem } from '@/features/events/projection';
import { useTheme } from '@/shared/theme';
import { formatWhen } from '@/shared/time';
import { useNotes } from './useNotes';

export function NotesScreen() {
  const space = useOpenSpace();
  const { notes } = useNotes();
  const router = useRouter();
  const t = useTheme();
  const accent = space.meta.accent;

  const openNote = (id: string) => router.push({ pathname: '/space/note/[id]', params: { id } });

  return (
    <View style={styles.root}>
      <View style={styles.bar}>
        <Text style={[styles.h2, { color: t.ink }]}>Notes</Text>
        <Pressable
          onPress={() => openNote('new')}
          accessibilityRole="button"
          style={({ pressed }) => [styles.pill, { backgroundColor: accent, opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={styles.pillText}>New note</Text>
        </Pressable>
      </View>
      <FlatList
        data={notes ?? []}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          notes ? (
            <View style={styles.empty}>
              <Text style={[styles.emptyTitle, { color: t.ink }]}>No notes yet</Text>
              <Text style={{ color: t.mut, textAlign: 'center' }}>Everything here is encrypted.</Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => <NoteRow note={item} onPress={() => openNote(item.id)} />}
      />
    </View>
  );
}

function NoteRow({ note, onPress }: { note: NoteItem; onPress: () => void }) {
  const t = useTheme();
  const preview = note.body.split('\n').filter(Boolean).slice(0, 3).join(', ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.note, { backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }]}
    >
      <Text style={[styles.noteTitle, { color: t.ink }]} numberOfLines={1}>
        {note.title || 'Untitled'}
      </Text>
      <Text style={{ color: t.mut, fontSize: 14 }} numberOfLines={2}>
        {preview || 'Empty note'}
      </Text>
      <Text style={[styles.time, { color: t.mut }]}>{formatWhen(note.updatedAt)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  h2: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 14, minHeight: 40 },
  pillText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  note: { borderRadius: 16, padding: 14 },
  noteTitle: { fontSize: 16, fontWeight: '600', marginBottom: 2 },
  time: { fontSize: 12, marginTop: 6 },
  empty: { alignItems: 'center', paddingVertical: 60, gap: 4 },
  emptyTitle: { fontSize: 17, fontWeight: '600' },
});
