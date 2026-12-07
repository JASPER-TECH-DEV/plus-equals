import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '@/features/sync/api';
import { backendConfigured } from '@/features/sync/client';
import { useSync } from '@/features/sync/SyncProvider';
import { useOpenSpace, useSession } from '@/features/vault/session';
import { nextKeyring, saveKeyring } from '@/features/vault/vault';
import { useTheme } from '@/shared/theme';
import { ActionSheet, Button } from '@/shared/ui';
import { section } from './styles';

export function PartnerSection() {
  const space = useOpenSpace();
  const { setKeyring } = useSession();
  const { partner, state, engine } = useSync();
  const router = useRouter();
  const t = useTheme();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState(false);

  if (!backendConfigured) return null;

  /** Cuts the partner off on the server, then switches to a key they never had. */
  async function removePartner() {
    setError(false);
    try {
      await api.removePartner(space.id);
      const keyring = nextKeyring(space.keyring);
      await saveKeyring(space, keyring);
      setKeyring(keyring);
      await engine.refreshMembers();
    } catch {
      setError(true);
    }
  }

  const name = space.meta.name;

  return (
    <>
      <Text style={[section.heading, { color: t.ink }]}>Partner</Text>
      <Text style={[section.text, { color: t.mut }]}>
        {error
          ? 'Could not remove your partner. Check the connection and try again.'
          : partner
            ? `${name} is connected. Messages, notes, photos and files sync between your two phones. If ${name} changes phones, remove them here and invite them again: everything comes back.`
            : state === 'offline'
              ? 'Offline. Sharing needs a connection.'
              : 'Nobody else is in this space yet. Invite one person by showing them a QR code.'}
      </Text>
      <View style={section.row}>
        {partner ? (
          <Button label={`Remove ${name}`} onPress={() => setConfirming(true)} danger />
        ) : (
          <Button label="Invite partner" onPress={() => router.push('/space/invite')} primary color={space.meta.accent} />
        )}
      </View>
      <ActionSheet
        visible={confirming}
        title={`${name} loses access right away. Anything added from now on uses a new key their phone never had.`}
        actions={[{ label: `Remove ${name}`, danger: true, run: removePartner }]}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}
