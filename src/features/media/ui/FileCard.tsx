import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { MediaRef } from '@/features/events/types';
import { formatBytes } from '@/shared/time';
import { saveOrShare } from '../files';
import { loadMedia } from '../media';

type Props = { media: MediaRef; color: string; sub: string; onError?: () => void };

export function iconForMime(mime: string): keyof typeof Ionicons.glyphMap {
  if (mime.startsWith('image/')) return 'image-outline';
  if (mime.startsWith('audio/')) return 'musical-notes-outline';
  if (mime.startsWith('video/')) return 'film-outline';
  if (mime === 'application/pdf') return 'document-text-outline';
  if (/zip|compressed|tar/.test(mime)) return 'archive-outline';
  return 'document-outline';
}

export function FileCard({ media, color, sub, onError }: Props) {
  const [busy, setBusy] = useState(false);

  async function open() {
    setBusy(true);
    try {
      await saveOrShare(await loadMedia(media), media.name ?? 'file', media.mime);
    } catch {
      onError?.();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Open ${media.name ?? 'file'}`} style={styles.row}>
      <View style={styles.icon}>{busy ? <ActivityIndicator color={color} /> : <Ionicons name={iconForMime(media.mime)} size={28} color={color} />}</View>
      <View style={styles.body}>
        <Text style={[styles.name, { color }]} numberOfLines={2}>
          {media.name ?? 'File'}
        </Text>
        <Text style={[styles.size, { color: sub }]}>{formatBytes(media.size)}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 200, paddingVertical: 4 },
  icon: { width: 32, alignItems: 'center' },
  body: { flex: 1 },
  name: { fontSize: 15, fontWeight: '600' },
  size: { fontSize: 12, marginTop: 2 },
});
