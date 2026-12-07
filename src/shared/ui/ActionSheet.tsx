import { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/shared/theme';

export type SheetAction = { label: string; run: () => void; danger?: boolean };

type Props = { visible: boolean; actions: SheetAction[]; onClose: () => void; title?: string; header?: ReactNode };

export function ActionSheet({ visible, actions, onClose, title, header }: Props) {
  const t = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <View style={[styles.sheet, { backgroundColor: t.bg }]}>
          {header}
          {title && <Text style={[styles.title, { color: t.mut, borderBottomColor: t.line }]}>{title}</Text>}
          {actions.map((action) => (
            <Pressable
              key={action.label}
              accessibilityRole="button"
              onPress={() => {
                onClose();
                action.run();
              }}
              style={({ pressed }) => [styles.item, { borderBottomColor: t.line }, pressed && { backgroundColor: t.card }]}
            >
              <Text style={[styles.label, { color: action.danger ? t.danger : t.ink }]}>{action.label}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end', padding: 12 },
  sheet: { borderRadius: 16, overflow: 'hidden', maxWidth: 520, width: '100%', alignSelf: 'center' },
  title: { fontSize: 13, textAlign: 'center', padding: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  item: { paddingVertical: 16, paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { fontSize: 17, textAlign: 'center' },
});
