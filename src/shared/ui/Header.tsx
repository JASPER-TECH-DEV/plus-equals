import { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/shared/theme';
import { Avatar } from './Avatar';

type Props = {
  title: string;
  subtitle?: string;
  accent?: string;
  left?: ReactNode;
  right?: ReactNode;
};

export function Header({ title, subtitle, accent, left, right }: Props) {
  const t = useTheme();
  return (
    <View style={[styles.header, { borderBottomColor: t.line }]}>
      {left}
      {accent && <Avatar name={title} color={accent} />}
      <View style={styles.titles}>
        <Text style={[styles.title, { color: t.ink }]} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={[styles.subtitle, { color: t.mut }]} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titles: { flex: 1 },
  title: { fontSize: 17, fontWeight: '600' },
  subtitle: { fontSize: 13 },
});
