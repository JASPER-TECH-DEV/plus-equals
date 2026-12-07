import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { MediaRef } from '@/features/events/types';
import { formatDuration } from '@/shared/time';
import { useFileUri } from '../useMedia';

type Props = { media: MediaRef; color: string; track: string };

export function VoicePlayer({ media, color, track }: Props) {
  const [wanted, setWanted] = useState(false);
  const startWhenReady = useRef(false);
  const { uri, failed } = useFileUri(media, wanted);
  const player = useAudioPlayer(uri ?? null, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    if (uri && status.isLoaded && startWhenReady.current) {
      startWhenReady.current = false;
      player.play();
    }
  }, [uri, status.isLoaded, player]);

  useEffect(() => {
    if (status.didJustFinish) {
      player.pause();
      player.seekTo(0);
    }
  }, [status.didJustFinish, player]);

  const total = media.durationMs ?? (status.duration ? status.duration * 1000 : 0);
  const position = status.currentTime * 1000;
  const progress = total ? Math.min(1, position / total) : 0;
  const loading = wanted && !uri && !failed;

  function toggle() {
    if (!wanted) {
      startWhenReady.current = true;
      return setWanted(true);
    }
    if (status.playing) player.pause();
    else player.play();
  }

  return (
    <View style={styles.row}>
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={status.playing ? 'Pause voice message' : 'Play voice message'} hitSlop={8}>
        {loading ? (
          <ActivityIndicator color={color} style={styles.icon} />
        ) : (
          <Ionicons name={failed ? 'alert-circle' : status.playing ? 'pause' : 'play'} size={30} color={color} style={styles.icon} />
        )}
      </Pressable>
      <View style={styles.body}>
        <View style={[styles.track, { backgroundColor: track }]}>
          <View style={[styles.fill, { backgroundColor: color, width: `${progress * 100}%` }]} />
        </View>
        <Text style={[styles.time, { color }]}>{formatDuration(status.playing || position > 0 ? position : total)}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 200, paddingVertical: 2 },
  icon: { width: 30, height: 30 },
  body: { flex: 1, gap: 4 },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4 },
  time: { fontSize: 12, fontVariant: ['tabular-nums'] },
});
