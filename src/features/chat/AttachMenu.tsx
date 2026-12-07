import { Ionicons } from '@expo/vector-icons';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/shared/theme';

export type AttachChoice = 'library' | 'camera' | 'file';

type Props = { visible: boolean; onClose: () => void; onPick: (choice: AttachChoice) => void };

const CHOICES: { id: AttachChoice; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'library', label: 'Photo', icon: 'image-outline' },
  ...(Platform.OS === 'web' ? [] : [{ id: 'camera' as const, label: 'Camera', icon: 'camera-outline' as const }]),
  { id: 'file', label: 'File', icon: 'document-outline' },
];

export function AttachMenu({ visible, onClose, onPick }: Props) {
  const t = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close">
        <View style={[styles.sheet, { backgroundColor: t.bg }]}>
          {CHOICES.map((c) => (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityLabel={c.label}
              onPress={() => {
                onClose();
                onPick(c.id);
              }}
              style={({ pressed }) => [styles.item, pressed && { backgroundColor: t.card }]}
            >
              <View style={[styles.icon, { backgroundColor: t.card }]}>
                <Ionicons name={c.icon} size={24} color={t.ink} />
              </View>
              <Text style={{ color: t.ink }}>{c.label}</Text>
            </Pressable>
          ))}
        </View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end', padding: 12 },
  sheet: { flexDirection: 'row', justifyContent: 'space-around', borderRadius: 16, paddingVertical: 14, maxWidth: 520, width: '100%', alignSelf: 'center' },
  item: { alignItems: 'center', gap: 6, padding: 10, borderRadius: 12, minWidth: 80 },
  icon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
});
