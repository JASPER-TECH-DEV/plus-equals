import { useRouter } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useOpenSpace } from '@/features/vault/session';
import type { NoteItem } from '@/features/events/projection';
import { useTheme } from '@/shared/theme';
import { formatWhen } from '@/shared/time';
import { EmptyState, TabTitle } from '@/shared/ui';
import { useNotes } from './useNotes';

export function NotesScreen() {
  const space = useOpenSpace();
  const { notes } = useNotes();
  const router = useRouter();
  const accent = space.meta.accent;

  const openNote = (id: string) => router.push({ pathname: '/space/note/[id]', params: { id } });

  return (
    <View style={styles.root}>
      <TabTitle title="Notes" color={accent} action={{ label: 'New note', icon: 'add', onPress: () => openNote('new') }} />
      <FlatList
        data={notes ?? []}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={notes ? <EmptyState title="No notes yet" text="Everything here is encrypted." /> : undefined}
        renderItem={({ item }) => <NoteRow note={item} partnerName={space.meta.name} onPress={() => openNote(item.id)} />}
      />
    </View>
  );
}

function NoteRow({ note, partnerName, onPress }: { note: NoteItem; partnerName: string; onPress: () => void }) {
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
      <Text style={[styles.time, { color: t.mut }]}>
        {formatWhen(note.updatedAt)} · {note.editedByMe ? 'You' : partnerName}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  note: { borderRadius: 16, padding: 14 },
  noteTitle: { fontSize: 16, fontWeight: '600', marginBottom: 2 },
  time: { fontSize: 12, marginTop: 6 },
});
