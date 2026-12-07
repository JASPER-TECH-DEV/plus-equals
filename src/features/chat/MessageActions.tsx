import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Message } from '@/features/events/projection';
import { useTheme } from '@/shared/theme';

type Props = {
  message: Message | null;
  onClose: () => void;
  onReply: (m: Message) => void;
  onCopy?: (m: Message) => void;
  onDelete: (m: Message) => void;
};

export function MessageActions({ message, onClose, onReply, onCopy, onDelete }: Props) {
  const t = useTheme();
  const items = message
    ? [
        { label: 'Reply', run: () => onReply(message) },
        ...(message.text && onCopy ? [{ label: 'Copy text', run: () => onCopy(message) }] : []),
        ...(message.mine ? [{ label: 'Delete for both', run: () => onDelete(message), danger: true }] : []),
      ]
    : [];

  return (
    <Modal visible={!!message} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <View style={[styles.sheet, { backgroundColor: t.bg }]}>
          {items.map((item) => (
            <Pressable
              key={item.label}
              accessibilityRole="button"
              onPress={() => {
                onClose();
                item.run();
              }}
              style={({ pressed }) => [styles.item, { borderBottomColor: t.line }, pressed && { backgroundColor: t.card }]}
            >
              <Text style={[styles.label, { color: 'danger' in item && item.danger ? t.danger : t.ink }]}>{item.label}</Text>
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
  item: { paddingVertical: 16, paddingHorizontal: 18, borderBottomWidth: StyleSheet.hairlineWidth },
  label: { fontSize: 17, textAlign: 'center' },
});
