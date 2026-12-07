import { useCallback, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

const SHOW_MS = 3500;

/** A short message that fades away on its own. Render `toast` near the bottom of the screen. */
export function useToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((text: string) => {
    if (timer.current) clearTimeout(timer.current);
    setMessage(text);
    timer.current = setTimeout(() => setMessage(null), SHOW_MS);
  }, []);

  const toast = message ? (
    <View style={styles.wrap} pointerEvents="none">
      <Text style={styles.text} accessibilityLiveRegion="polite">
        {message}
      </Text>
    </View>
  ) : null;

  return { toast, show };
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 72, alignItems: 'center' },
  text: { backgroundColor: 'rgba(0,0,0,0.8)', color: '#fff', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, overflow: 'hidden', fontSize: 14 },
});
