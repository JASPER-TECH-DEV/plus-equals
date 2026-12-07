import { StyleSheet, Text, View } from 'react-native';

type Props = {
  value: string;
  /** Shows a small "M" like a calculator with something in memory. */
  memory?: boolean;
};

export function Display({ value, memory }: Props) {
  return (
    <View style={styles.display}>
      <Text style={[styles.memory, !memory && styles.hidden]} accessibilityElementsHidden importantForAccessibility="no">
        M
      </Text>
      <Text
        style={styles.value}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.4}
        accessibilityLiveRegion="polite"
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  display: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 26, paddingBottom: 8 },
  memory: { color: '#a5a5a5', fontSize: 15, fontWeight: '600', marginBottom: 4 },
  hidden: { opacity: 0 },
  value: { color: '#fff', fontSize: 88, fontWeight: '300', textAlign: 'right', letterSpacing: -1 },
});
