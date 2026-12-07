import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Activity } from '@/features/events/projection';
import { useSpaceData } from '@/features/events/SpaceDataProvider';
import { useOpenSpace } from '@/features/vault/session';
import { useTheme } from '@/shared/theme';
import { formatClock, formatDay } from '@/shared/time';
import { EmptyState, Header, IconButton, ModeSwitch } from '@/shared/ui';
import { ACTIVITY_ICONS, describe } from './describe';

type Filter = 'partner' | 'all';

function byDay(items: Activity[]) {
  const sections: { title: string; data: Activity[] }[] = [];
  for (const a of items) {
    const title = formatDay(a.at);
    const last = sections[sections.length - 1];
    if (last?.title === title) last.data.push(a);
    else sections.push({ title, data: [a] });
  }
  return sections;
}

export function ActivityScreen() {
  const space = useOpenSpace();
  const { state } = useSpaceData();
  const router = useRouter();
  const t = useTheme();
  const [filter, setFilter] = useState<Filter>('partner');
  const partner = space.meta.name;
  const accent = space.meta.accent;

  const sections = useMemo(
    () => byDay(filter === 'partner' ? state.activity.filter((a) => !a.mine) : state.activity),
    [state.activity, filter],
  );

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: t.bg }]}>
      <Header title="Activity" left={<IconButton name="chevron-back" label="Back" onPress={() => router.back()} color={accent} />} />
      <View style={styles.filter}>
        <ModeSwitch
          value={filter}
          accent={accent}
          onChange={setFilter}
          options={[
            { value: 'partner', label: partner },
            { value: 'all', label: 'Both of you' },
          ]}
        />
      </View>
      <SectionList
        sections={sections}
        keyExtractor={(a) => a.id}
        contentContainerStyle={styles.list}
        stickySectionHeadersEnabled={false}
        ListEmptyComponent={<EmptyState title="Nothing yet" text={`What ${partner} does in this space will show up here.`} />}
        renderSectionHeader={({ section }) => <Text style={[styles.day, { color: t.mut }]}>{section.title}</Text>}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <View style={[styles.icon, { backgroundColor: item.mine ? t.card : accent }]}>
              <Ionicons name={ACTIVITY_ICONS[item.type] as keyof typeof Ionicons.glyphMap} size={16} color={item.mine ? t.mut : '#fff'} />
            </View>
            <Text style={[styles.text, { color: t.ink }]}>
              <Text style={styles.who}>{item.mine ? 'You' : partner}</Text> {describe(item)}
            </Text>
            <Text style={[styles.time, { color: t.mut }]}>{formatClock(item.at)}</Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  filter: { paddingHorizontal: 16, paddingTop: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  list: { paddingHorizontal: 16, paddingBottom: 32, maxWidth: 560, width: '100%', alignSelf: 'center' },
  day: { fontSize: 13, fontWeight: '600', marginTop: 18, marginBottom: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  icon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, fontSize: 15, lineHeight: 20 },
  who: { fontWeight: '700' },
  time: { fontSize: 12, fontVariant: ['tabular-nums'] },
});
