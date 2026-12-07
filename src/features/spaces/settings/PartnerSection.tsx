import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import { backendConfigured } from '@/features/sync/client';
import { useSync } from '@/features/sync/SyncProvider';
import { useOpenSpace } from '@/features/vault/session';
import { useTheme } from '@/shared/theme';
import { Button } from '@/shared/ui';
import { section } from './styles';

export function PartnerSection() {
  const space = useOpenSpace();
  const { partner, state } = useSync();
  const router = useRouter();
  const t = useTheme();

  if (!backendConfigured) return null;

  return (
    <>
      <Text style={[section.heading, { color: t.ink }]}>Partner</Text>
      <Text style={[section.text, { color: t.mut }]}>
        {partner
          ? `${space.meta.name} is connected. Messages, notes, photos and files sync between your two phones.`
          : state === 'offline'
            ? 'Offline. Sharing needs a connection.'
            : 'Nobody else is in this space yet. Invite one person by showing them a QR code.'}
      </Text>
      {!partner && (
        <View style={section.row}>
          <Button label="Invite partner" onPress={() => router.push('/space/invite')} primary color={space.meta.accent} />
        </View>
      )}
    </>
  );
}
