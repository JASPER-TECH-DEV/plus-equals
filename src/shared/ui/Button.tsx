import { ReactNode } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useTheme } from '@/shared/theme';

type Props = {
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
  color?: string;
  disabled?: boolean;
  children?: ReactNode;
};

export function Button({ label, onPress, primary, danger, color, disabled, children }: Props) {
  const t = useTheme();
  const bg = primary ? (danger ? t.danger : color ?? t.ink) : t.card;
  const fg = primary ? '#fff' : danger ? t.danger : t.ink;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label || undefined}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.btn, { backgroundColor: bg, opacity: pressed || disabled ? 0.7 : 1 }]}
    >
      {children}
      {!!label && <Text style={[styles.label, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    flex: 1,
    minHeight: 50,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 14,
  },
  label: { fontSize: 16, fontWeight: '600' },
});
