import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AutoLock } from '@/features/vault/AutoLock';
import { SessionProvider } from '@/features/vault/session';
import { registerServiceWorker } from '@/shared/pwa';

registerServiceWorker();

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
