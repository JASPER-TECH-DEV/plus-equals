import { Stack } from 'expo-router';
import { SpaceDataProvider } from '@/features/events/SpaceDataProvider';
import { SyncProvider } from '@/features/sync/SyncProvider';
import { SpaceGuard } from '@/features/vault/SpaceGuard';

export default function SpaceLayout() {
  return (
    <SpaceGuard>
      <SyncProvider>
        <SpaceDataProvider>
          <Stack screenOptions={{ headerShown: false }} />
        </SpaceDataProvider>
      </SyncProvider>
    </SpaceGuard>
  );
}
