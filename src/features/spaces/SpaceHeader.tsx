import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { backendConfigured } from '@/features/sync/client';
import { SyncState } from '@/features/sync/SpaceSync';
import { useSync } from '@/features/sync/SyncProvider';
import { useOpenSpace, useSession } from '@/features/vault/session';
import { Header, IconButton } from '@/shared/ui';

type Status = { state: SyncState; paired: boolean; online: boolean; typing: boolean };

function subtitle({ state, paired, online, typing }: Status) {
  if (!backendConfigured || state === 'local') return 'On this phone only';
  if (state === 'offline') return 'Offline · changes will sync later';
  if (state === 'connecting') return 'Connecting…';
  if (!paired) return 'Not shared yet';
  if (typing) return 'typing…';
  return online ? 'Here now' : 'Connected';
}

export function SpaceHeader() {
  const space = useOpenSpace();
  const { lock } = useSession();
  const { state, partner, partnerOnline, partnerTyping } = useSync();
  const router = useRouter();

  return (
    <Header
      title={space.meta.name}
      subtitle={subtitle({ state, paired: !!partner, online: partnerOnline, typing: partnerTyping })}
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
