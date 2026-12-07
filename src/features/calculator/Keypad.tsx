import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Key, Op } from './logic';

const ROWS: Key[][] = [
  ['AC', '±', '%', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['0', '.', '='],
];

const OPERATORS: Key[] = ['÷', '×', '−', '+', '='];
const FUNCTIONS: Key[] = ['AC', '±', '%'];
const ORANGE = '#ff9f0a';
const GAP = 12;
const PADDING = 16;

type Props = {
  size: number;
  clearLabel: 'AC' | 'C';
  activeOp: Op | null;
  onKey: (key: Key) => void;
  onHoldEquals: () => void;
};

export function Keypad({ size, clearLabel, activeOp, onKey, onHoldEquals }: Props) {
  return (
    <View style={styles.pad}>
      {ROWS.map((row, i) => (
        <View key={i} style={styles.row}>
          {row.map((key) => (
            <KeyButton
              key={key}
              k={key}
              size={size}
              label={key === 'AC' ? clearLabel : key}
              active={activeOp === key}
              onPress={() => onKey(key)}
              onLongPress={key === '=' ? onHoldEquals : undefined}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

type KeyProps = {
  k: Key;
  label: string;
  size: number;
  active: boolean;
  onPress: () => void;
  onLongPress?: () => void;
};

function KeyButton({ k, label, size, active, onPress, onLongPress }: KeyProps) {
  const isOp = OPERATORS.includes(k);
  const isFn = FUNCTIONS.includes(k);
  const wide = k === '0';
  const background = active ? '#fff' : isOp ? ORANGE : isFn ? '#a5a5a5' : '#333335';
  const color = active ? ORANGE : isFn ? '#000' : '#fff';
  const fontSize = size * (isOp ? 0.46 : isFn ? 0.34 : 0.4);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={600}
      style={({ pressed }) => [
        styles.key,
        { height: size, width: wide ? size * 2 + GAP : size, borderRadius: size / 2, backgroundColor: background },
        wide && { alignItems: 'flex-start', paddingLeft: size * 0.38 },
        pressed && styles.pressed,
      ]}
    >
      <Text style={[styles.label, { fontSize, color }]}>{label}</Text>
    </Pressable>
  );
}

export function keySize(width: number, height: number) {
  const w = Math.min(width, 440);
  return Math.min((w - PADDING * 2 - GAP * 3) / 4, (height - 260) / 5 - GAP);
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: PADDING, gap: GAP },
  row: { flexDirection: 'row', gap: GAP },
  key: { alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  label: { fontWeight: '500' },
});
