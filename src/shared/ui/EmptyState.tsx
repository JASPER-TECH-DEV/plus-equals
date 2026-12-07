import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/shared/theme';

export function EmptyState({ title, text }: { title: string; text: string }) {
  const t = useTheme();
  return (
    <View style={styles.wrap}>
      <Text style={[styles.title, { color: t.ink }]}>{title}</Text>
      <Text style={[styles.text, { color: t.mut }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 32, gap: 4 },
  title: { fontSize: 17, fontWeight: '600' },
  text: { textAlign: 'center' },
});
