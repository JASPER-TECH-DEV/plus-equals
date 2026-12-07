import { useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { pickDocument } from '@/features/media/pickers';
import { FileCard } from '@/features/media/ui/FileCard';
import { useMediaUpload } from '@/features/media/useMediaUpload';
import { useOpenSpace } from '@/features/vault/session';
import { useTheme } from '@/shared/theme';
import { formatWhen } from '@/shared/time';
import { ActionSheet, EmptyState, IconButton, TabTitle, useToast } from '@/shared/ui';
import { FileEntry, useFiles } from './useFiles';

export function FilesScreen() {
  const space = useOpenSpace();
  const { files, add, remove, canRemove } = useFiles();
  const { toast, show } = useToast();
  const { upload, busy } = useMediaUpload(show);
  const [confirming, setConfirming] = useState<FileEntry | null>(null);
  const t = useTheme();
  const accent = space.meta.accent;

  async function addFile() {
    const media = await upload(pickDocument);
    if (media) await add(media);
  }

  return (
    <View style={styles.root}>
      <TabTitle title="Files" color={accent} action={{ label: 'Add file', icon: 'add', onPress: addFile, busy }} />
      <FlatList
        data={files ?? []}
        keyExtractor={(f) => f.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={files ? <EmptyState title="No files yet" text="Documents are encrypted on your phone before they are uploaded." /> : undefined}
        renderItem={({ item }) => (
          <View style={[styles.row, { backgroundColor: t.card }]}>
            <View style={styles.card}>
              <FileCard media={item.media} color={t.ink} sub={t.mut} onError={() => show('Could not open the file')} />
              <Text style={[styles.meta, { color: t.mut }]}>
                {item.mine ? 'You' : space.meta.name} · {formatWhen(item.at)}
                {item.fromChat ? ' · in chat' : ''}
              </Text>
            </View>
            {canRemove(item) && <IconButton name="trash-outline" label={`Delete ${item.media.name ?? 'file'}`} onPress={() => setConfirming(item)} color={t.mut} />}
          </View>
        )}
      />
      {toast}
      <ActionSheet
        visible={!!confirming}
        title={confirming?.media.name}
        actions={confirming ? [{ label: 'Delete for both', danger: true, run: () => remove(confirming) }] : []}
        onClose={() => setConfirming(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  list: { paddingHorizontal: 16, paddingBottom: 24, gap: 10, maxWidth: 720, width: '100%', alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, paddingLeft: 12, paddingVertical: 8 },
  card: { flex: 1 },
  meta: { fontSize: 12, marginLeft: 42 },
});
