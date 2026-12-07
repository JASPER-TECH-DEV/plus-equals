import { Pressable, StyleSheet, View } from 'react-native';
import { ACCENTS, useTheme } from '@/shared/theme';

export function ColorPicker({ value, onChange }: { value: string; onChange: (color: string) => void }) {
  const t = useTheme();
  return (
    <View style={styles.row} accessibilityRole="radiogroup">
      {ACCENTS.map((c) => (
        <Pressable
          key={c}
          onPress={() => onChange(c)}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === c }}
          accessibilityLabel={`Colour ${c}`}
          style={[styles.swatch, { backgroundColor: c, borderColor: value === c ? t.ink : 'transparent' }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 3 },
});
