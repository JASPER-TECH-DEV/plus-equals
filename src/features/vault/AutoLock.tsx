import * as ScreenCapture from 'expo-screen-capture';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { currentUserId } from '@/features/sync/client';
import { useSession } from './session';
import { getDevice } from './vault';

/** Locks the moment the app leaves the foreground, including the iOS app switcher. */
export function AutoLock() {
  const { lock } = useSession();

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') lock();
    });
    return () => sub.remove();
  }, [lock]);

  useEffect(() => {
    // Warm up the keystore read so the first code check feels instant.
    getDevice().catch(() => undefined);
    currentUserId().catch(() => undefined);
    if (Platform.OS === 'ios') ScreenCapture.enableAppSwitcherProtectionAsync(0.9).catch(() => undefined);
  }, []);

  return null;
}
