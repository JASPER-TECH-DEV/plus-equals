import { useState } from 'react';
import { Text, View } from 'react-native';
import { eventStore } from '@/features/events/store';
import { useOpenSpace, useSession } from '@/features/vault/session';
import { deleteSpace } from '@/features/vault/vault';
import { useTheme } from '@/shared/theme';
import { Button } from '@/shared/ui';
import { section } from './styles';

export function DangerSection() {
  const space = useOpenSpace();
  const { lock } = useSession();
  const t = useTheme();
  const [armed, setArmed] = useState(false);

  async function onDelete() {
    if (!armed) return setArmed(true);
    await deleteSpace(space.id);
    await eventStore.clear(space.id);
    lock();
  }

  return (
    <>
      <Text style={[section.heading, { color: t.ink }]}>Delete space</Text>
      <Text style={[section.text, { color: t.mut }]}>Removes everything in this space from this phone. This cannot be undone.</Text>
      <View style={section.row}>
        <Button label={armed ? 'Tap again to delete forever' : 'Delete space'} onPress={onDelete} danger primary={armed} />
      </View>
    </>
  );
}
