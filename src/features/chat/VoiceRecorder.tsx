import { Ionicons } from '@expo/vector-icons';
import {
  RecordingOptions,
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { readUri } from '@/features/media/files';
import { useTheme } from '@/shared/theme';
import { formatDuration } from '@/shared/time';
import { IconButton } from '@/shared/ui';

export const MAX_VOICE_MS = 5 * 60_000;

const VOICE: RecordingOptions = { ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64_000 };

export type Recording = { bytes: Uint8Array; mime: string; durationMs: number; name: string };

type Props = {
  accent: string;
  onDone: (recording: Recording) => void;
  onDenied: () => void;
  onActiveChange: (active: boolean) => void;
};

/** Tap the mic to start; send, or discard. Stops on its own at five minutes. */
export function VoiceRecorder({ accent, onDone, onDenied, onActiveChange }: Props) {
  const t = useTheme();
  const recorder = useAudioRecorder(VOICE);
  const status = useAudioRecorderState(recorder, 200);
  const [active, setActiveState] = useState(false);
  const finishing = useRef(false);

  function setActive(value: boolean) {
    setActiveState(value);
    onActiveChange(value);
  }

  async function start() {
    const permission = await requestRecordingPermissionsAsync();
    if (!permission.granted) return onDenied();
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    finishing.current = false;
    setActive(true);
  }

  async function finish(send: boolean) {
    if (finishing.current) return;
    finishing.current = true;
    const durationMs = Math.min(recorder.currentTime * 1000, MAX_VOICE_MS);
    await recorder.stop();
    await setAudioModeAsync({ allowsRecording: false });
    setActive(false);
    if (!send || !recorder.uri || durationMs < 500) return;
    const web = VOICE.web?.mimeType;
    const mime = web && recorder.uri.startsWith('blob:') ? web : 'audio/mp4';
    onDone({ bytes: await readUri(recorder.uri), mime, durationMs, name: `voice${mime === 'audio/mp4' ? '.m4a' : '.webm'}` });
  }

  const elapsed = status.durationMillis;
  const reachedLimit = active && elapsed >= MAX_VOICE_MS;

  const stopAtLimit = useEffectEvent(() => finish(true));

  useEffect(() => {
    if (reachedLimit) stopAtLimit();
  }, [reachedLimit]);

  if (!active) return <IconButton name="mic-outline" label="Record voice message" onPress={start} color={accent} />;

  return (
    <View style={[styles.bar, { backgroundColor: t.card }]}>
      <IconButton name="trash-outline" label="Discard recording" onPress={() => finish(false)} color={t.danger} />
      <View style={[styles.dot, { backgroundColor: t.danger }]} />
      <Text style={[styles.time, { color: t.ink }]} accessibilityLiveRegion="polite">
        {formatDuration(elapsed)} / {formatDuration(MAX_VOICE_MS)}
      </Text>
      <Pressable onPress={() => finish(true)} accessibilityRole="button" accessibilityLabel="Send voice message" style={[styles.send, { backgroundColor: accent }]}>
        <Ionicons name="arrow-up" size={20} color="#fff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: 21, paddingRight: 4, minHeight: 42 },
  dot: { width: 8, height: 8, borderRadius: 4, marginHorizontal: 6 },
  time: { flex: 1, fontSize: 15, fontVariant: ['tabular-nums'] },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
