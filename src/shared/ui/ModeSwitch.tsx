import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/shared/theme';

type Option<T extends string> = { value: T; label: string };

export function ModeSwitch<T extends string>({
  value,
  options,
  accent,
  onChange,
}: {
  value: T;
  options: Option<T>[];
  accent: string;
  onChange: (value: T) => void;
}) {
  const t = useTheme();
  return (
    <View style={[styles.track, { backgroundColor: t.card }]} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.option, active && { backgroundColor: t.bg }]}
          >
            <Text style={[styles.label, { color: active ? accent : t.mut }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: 12, padding: 3, marginBottom: 6 },
  option: { flex: 1, minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 15, fontWeight: '600' },
});
