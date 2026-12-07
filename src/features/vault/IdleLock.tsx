import { ReactNode, useCallback, useEffect, useRef } from 'react';
import { Platform, View } from 'react-native';
import { useSession } from './session';

const IDLE_MS = 5 * 60_000;

/** Locks the open space after a few minutes without any touch or key press. */
export function IdleLock({ children }: { children: ReactNode }) {
  const { lock } = useSession();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reset = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(lock, IDLE_MS);
  }, [lock]);

  useEffect(() => {
    reset();
    const onKey = () => reset();
    if (Platform.OS === 'web') window.addEventListener('keydown', onKey);
    return () => {
      if (timer.current) clearTimeout(timer.current);
      if (Platform.OS === 'web') window.removeEventListener('keydown', onKey);
    };
  }, [reset]);

  return (
    <View style={{ flex: 1 }} onTouchStart={reset} onPointerDown={reset}>
      {children}
    </View>
  );
}
