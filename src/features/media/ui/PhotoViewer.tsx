import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { MediaRef } from '@/features/events/types';
import { IconButton } from '@/shared/ui';
import { EncryptedImage } from './EncryptedImage';

type Props = {
  media: MediaRef | null;
  onClose: () => void;
  onSave?: (media: MediaRef) => void;
  onDelete?: () => void;
};

export function PhotoViewer({ media, onClose, onSave, onDelete }: Props) {
  return (
    <Modal visible={!!media} animationType="fade" onRequestClose={onClose} transparent>
      <View style={styles.root}>
        {media && (
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close photo">
            <EncryptedImage media={media} style={StyleSheet.absoluteFill} fit="contain" />
          </Pressable>
        )}
        <SafeAreaView style={styles.bar} edges={['top']}>
          <IconButton name="close" label="Close" onPress={onClose} color="#fff" />
          <View style={styles.actions}>
            {media && onSave && <IconButton name="download-outline" label="Save" onPress={() => onSave(media)} color="#fff" />}
            {onDelete && <IconButton name="trash-outline" label="Delete" onPress={onDelete} color="#fff" />}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  bar: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8 },
  actions: { flexDirection: 'row' },
});
