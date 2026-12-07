import { Ionicons } from '@expo/vector-icons';
import { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/lib/theme';

type BtnProps = {
  label: string;
  onPress: () => void;
  primary?: boolean;
  danger?: boolean;
  color?: string;
  disabled?: boolean;
  children?: ReactNode;
};

export function Btn({ label, onPress, primary, danger, color, disabled, children }: BtnProps) {
  const t = useTheme();
  const bg = primary ? (danger ? t.danger : color ?? t.ink) : t.card;
  const fg = primary ? '#fff' : danger ? t.danger : t.ink;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label || undefined}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: pressed || disabled ? 0.75 : 1 }]}
    >
      {children}
      {!!label && <Text style={[s.btnText, { color: fg }]}>{label}</Text>}
    </Pressable>
  );
}

type IconName = ComponentProps<typeof Ionicons>['name'];

export function IconBtn({ name, label, onPress, color }: { name: IconName; label: string; onPress: () => void; color?: string }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={({ pressed }) => [s.icon, pressed && { backgroundColor: t.card }]}
    >
      <Ionicons name={name} size={24} color={color ?? t.ink} />
    </Pressable>
  );
}

export function Header({ left, title, titleNode, sub, right, accent }: { left?: ReactNode; title: string; titleNode?: ReactNode; sub?: string; right?: ReactNode; accent?: string }) {
  const t = useTheme();
  return (
    <View style={[s.header, { borderBottomColor: t.line }]}>
      {left}
      {accent && (
        <View style={[s.av, { backgroundColor: accent }]}>
          <Text style={s.avText}>{title.slice(0, 1).toUpperCase()}</Text>
        </View>
      )}
      <View style={{ flex: 1 }}>
        {titleNode ?? <Text style={[s.title, { color: t.ink }]} numberOfLines={1}>{title}</Text>}
        {!!sub && <Text style={[s.sub, { color: t.mut }]} numberOfLines={1}>{sub}</Text>}
      </View>
      {right}
    </View>
  );
}

const s = StyleSheet.create({
  btn: { flex: 1, minHeight: 50, borderRadius: 14, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 14 },
  btnText: { fontSize: 16, fontWeight: '600' },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  av: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avText: { color: '#fff', fontWeight: '700', fontSize: 17 },
  title: { fontSize: 17, fontWeight: '600' },
  sub: { fontSize: 13 },
});
