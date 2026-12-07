import { Stack } from 'expo-router';
import { SpaceGuard } from '@/features/vault/SpaceGuard';

export default function SpaceLayout() {
  return (
    <SpaceGuard>
      <Stack screenOptions={{ headerShown: false }} />
    </SpaceGuard>
  );
}
