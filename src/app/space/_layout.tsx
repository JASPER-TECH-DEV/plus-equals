import { Stack } from 'expo-router';
import { SpaceDataProvider } from '@/features/events/SpaceDataProvider';
import { SpaceGuard } from '@/features/vault/SpaceGuard';

export default function SpaceLayout() {
  return (
    <SpaceGuard>
      <SpaceDataProvider>
        <Stack screenOptions={{ headerShown: false }} />
      </SpaceDataProvider>
    </SpaceGuard>
  );
}
