import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { backendConfigured } from '@/features/sync/client';
import { SyncState } from '@/features/sync/SpaceSync';
import { useSync } from '@/features/sync/SyncProvider';
import { useOpenSpace, useSession } from '@/features/vault/session';
import { Header, IconButton } from '@/shared/ui';

function subtitle(state: SyncState, paired: boolean) {
  if (!backendConfigured || state === 'local') return 'On this phone only';
  if (state === 'offline') return 'Offline · changes will sync later';
  if (state === 'connecting') return 'Connecting…';
  return paired ? 'Connected' : 'Not shared yet';
}

export function SpaceHeader() {
  const space = useOpenSpace();
  const { lock } = useSession();
  const { state, partner } = useSync();
  const router = useRouter();

  return (
    <Header
      title={space.meta.name}
      subtitle={subtitle(state, !!partner)}
      accent={space.meta.accent}
      left={<IconButton name="calculator-outline" label="Hide and return to calculator" onPress={lock} />}
      right={
        <View style={{ flexDirection: 'row' }}>
          {backendConfigured && !partner && (
            <IconButton name="person-add-outline" label="Invite partner" onPress={() => router.push('/space/invite')} />
          )}
          <IconButton name="pulse-outline" label="Activity" onPress={() => router.push('/space/activity')} />
          <IconButton name="settings-outline" label="Space settings" onPress={() => router.push('/space/settings')} />
        </View>
      }
    />
  );
}
