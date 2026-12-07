import { Stack } from 'expo-router';
import * as ScreenCapture from 'expo-screen-capture';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { getDevice } from '@/lib/vault';
import { SessionProvider, useSession } from '@/lib/session';

/** Locks the moment the app leaves the foreground (incl. iOS app switcher). */
function AutoLock() {
  const { lock } = useSession();
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') lock();
    });
    return () => sub.remove();
  }, [lock]);
  useEffect(() => {
    // Warm up the keystore read so the first code check is quick.
    getDevice().catch(() => undefined);
    if (Platform.OS === 'ios') ScreenCapture.enableAppSwitcherProtectionAsync(0.9).catch(() => undefined);
  }, []);
  return null;
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <AutoLock />
        <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="create" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="space" />
        </Stack>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
