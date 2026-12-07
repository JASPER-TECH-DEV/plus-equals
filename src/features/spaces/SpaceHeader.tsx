import { useRouter } from 'expo-router';
import { View } from 'react-native';
import { useOpenSpace, useSession } from '@/features/vault/session';
import { Header, IconButton } from '@/shared/ui';

export function SpaceHeader({ subtitle }: { subtitle?: string }) {
  const space = useOpenSpace();
  const { lock } = useSession();
  const router = useRouter();

  return (
    <Header
      title={space.meta.name}
      subtitle={subtitle}
      accent={space.meta.accent}
      left={<IconButton name="calculator-outline" label="Hide and return to calculator" onPress={lock} />}
      right={
        <View style={{ flexDirection: 'row' }}>
          <IconButton name="settings-outline" label="Space settings" onPress={() => router.push('/space/settings')} />
        </View>
      }
    />
  );
}
