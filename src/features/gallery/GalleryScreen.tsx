import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { saveOrShare } from '@/features/media/files';
import { loadMedia } from '@/features/media/media';
import { pickPhoto } from '@/features/media/pickers';
import { EncryptedImage } from '@/features/media/ui/EncryptedImage';
import { PhotoViewer } from '@/features/media/ui/PhotoViewer';
import { useMediaUpload } from '@/features/media/useMediaUpload';
import { useOpenSpace } from '@/features/vault/session';
import { ActionSheet, EmptyState, TabTitle, useToast } from '@/shared/ui';
import { GalleryItem, useGallery } from './useGallery';

const COLUMNS = 3;
const GAP = 3;
const MAX_WIDTH = 720;

export function GalleryScreen() {
  const space = useOpenSpace();
  const { items, add, remove, canRemove } = useGallery();
  const { toast, show } = useToast();
  const { upload, busy } = useMediaUpload(show);
  const { width } = useWindowDimensions();
  const [viewing, setViewing] = useState<GalleryItem | null>(null);
  const [confirming, setConfirming] = useState<GalleryItem | null>(null);
  const accent = space.meta.accent;
  const size = (Math.min(width, MAX_WIDTH) - GAP * (COLUMNS + 1)) / COLUMNS;

  async function addPhoto() {
    const media = await upload(() => pickPhoto('library'));
    if (media) await add(media);
  }

  async function save(item: GalleryItem) {
    try {
      await saveOrShare(await loadMedia(item.media), item.media.name ?? 'photo.jpg', item.media.mime);
    } catch {
      show('Could not save the photo');
    }
  }

  return (
    <View style={styles.root}>
      <TabTitle title="Gallery" color={accent} action={{ label: 'Add photo', icon: 'add', onPress: addPhoto, busy }} />
      <FlatList
        data={items ?? []}
        key={COLUMNS}
        numColumns={COLUMNS}
        keyExtractor={(item) => item.id}
        contentContainerStyle={[styles.grid, { maxWidth: MAX_WIDTH }]}
        columnWrapperStyle={{ gap: GAP }}
        ListEmptyComponent={items ? <EmptyState title="No photos yet" text="Photos you add here or send in chat show up in this gallery." /> : undefined}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => setViewing(item)}
            onLongPress={() => canRemove(item) && setConfirming(item)}
            accessibilityRole="imagebutton"
            accessibilityLabel={item.mine ? 'Photo you added' : `Photo from ${space.meta.name}`}
          >
            <EncryptedImage media={item.media} style={{ width: size, height: size }} />
          </Pressable>
        )}
      />
      {toast}
      <PhotoViewer
        media={viewing?.media ?? null}
        onClose={() => setViewing(null)}
        onSave={() => viewing && save(viewing)}
        onDelete={
          viewing && canRemove(viewing)
            ? () => {
                setConfirming(viewing);
                setViewing(null);
              }
            : undefined
        }
      />
      <ActionSheet
        visible={!!confirming}
        title={confirming?.fromChat ? 'This also removes the message from chat.' : 'The photo is removed for both of you.'}
        actions={confirming ? [{ label: 'Delete photo', danger: true, run: () => remove(confirming) }] : []}
        onClose={() => setConfirming(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  grid: { padding: GAP, gap: GAP, width: '100%', alignSelf: 'center' },
});
