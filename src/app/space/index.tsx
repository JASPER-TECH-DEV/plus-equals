import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EquationLine } from '@/components/Equation';
import { Header, IconBtn } from '@/components/ui';
import { useSession } from '@/lib/session';
import { useTheme, when } from '@/lib/theme';
import { listNotes, Note } from '@/lib/vault';

export default function SpaceHome() {
  const { space, lock } = useSession();
  const router = useRouter();
  const t = useTheme();
  const [notes, setNotes] = useState<Note[] | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!space) return;
      let alive = true;
      listNotes(space).then((n) => alive && setNotes(n));
      return () => { alive = false; };
    }, [space]),
  );

  if (!space) return null;
  const ac = space.meta.accent;

  return (
    <SafeAreaView style={[s.root, { backgroundColor: t.bg }]}>
      <StatusBar style="auto" />
      <Header
        left={<IconBtn name="calculator-outline" label="Hide and return to calculator" onPress={lock} />}
        title={space.meta.name}
        titleNode={<EquationLine name={space.meta.name} result={space.meta.result} accent={ac} />}
        sub="Private space"
        accent={ac}
        right={<IconBtn name="settings-outline" label="Space settings" onPress={() => router.push('/space/settings')} />}
      />
      <View style={s.bar}>
        <Text style={[s.h2, { color: t.ink }]}>Notes</Text>
        <Pressable
          onPress={() => router.push({ pathname: '/space/note', params: { id: 'new' } })}
          accessibilityRole="button"
          style={({ pressed }) => [s.pill, { backgroundColor: ac, opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={[s.pillText, { color: '#fff' }]}>New note</Text>
        </Pressable>
      </View>
      <FlatList
        data={notes ?? []}
        keyExtractor={(n) => n.id}
        contentContainerStyle={s.list}
        ListEmptyComponent={
          notes ? (
            <View style={s.empty}>
              <Text style={[s.emptyT, { color: t.ink }]}>No notes yet</Text>
              <Text style={{ color: t.mut, textAlign: 'center' }}>Everything here is encrypted on this phone.</Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push({ pathname: '/space/note', params: { id: item.id } })}
            style={({ pressed }) => [s.note, { backgroundColor: t.card, opacity: pressed ? 0.8 : 1 }]}
            accessibilityRole="button"
          >
            <Text style={[s.noteT, { color: t.ink }]} numberOfLines={1}>{item.title || 'Untitled'}</Text>
            <Text style={{ color: t.mut, fontSize: 14 }} numberOfLines={2}>
              {item.body.split('\n').filter(Boolean).slice(0, 3).join(', ') || 'Empty note'}
            </Text>
            <Text style={[s.time, { color: t.mut }]}>{when(item.updatedAt)}</Text>
          </Pressable>
        )}
      />
      <Text style={[s.soon, { color: t.mut, borderTopColor: t.line }]}>
        Chat, gallery, documents and sharing with another person arrive in the next phases.
      </Text>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  h2: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 14, minHeight: 40 },
  pillText: { fontWeight: '600', fontSize: 14 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
  note: { borderRadius: 16, padding: 14 },
  noteT: { fontSize: 16, fontWeight: '600', marginBottom: 2 },
  time: { fontSize: 12, marginTop: 6 },
  empty: { alignItems: 'center', paddingVertical: 60, gap: 4 },
  emptyT: { fontSize: 17, fontWeight: '600' },
  soon: { fontSize: 12, textAlign: 'center', padding: 12, borderTopWidth: StyleSheet.hairlineWidth },
});
