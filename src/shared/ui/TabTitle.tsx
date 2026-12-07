import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/shared/theme';
import type { IconName } from './IconButton';

type Action = { label: string; icon: IconName; onPress: () => void; busy?: boolean };

type Props = { title: string; color: string; action?: Action };

/** Large title at the top of a space tab, with an optional pill button. */
export function TabTitle({ title, color, action }: Props) {
  const t = useTheme();
  return (
    <View style={styles.bar}>
      <Text style={[styles.title, { color: t.ink }]} accessibilityRole="header">
        {title}
      </Text>
      {action && (
        <Pressable
          onPress={action.onPress}
          disabled={action.busy}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          style={({ pressed }) => [styles.pill, { backgroundColor: color, opacity: pressed || action.busy ? 0.8 : 1 }]}
        >
          {action.busy ? <ActivityIndicator color="#fff" size="small" /> : <Ionicons name={action.icon} size={18} color="#fff" />}
          <Text style={styles.pillText}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, paddingHorizontal: 14, minHeight: 40 },
  pillText: { color: '#fff', fontWeight: '600', fontSize: 14 },
});
