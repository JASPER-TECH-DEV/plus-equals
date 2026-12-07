import { useState } from 'react';
import { Text, TextInput } from 'react-native';
import { useOpenSpace, useSession } from '@/features/vault/session';
import { saveMeta } from '@/features/vault/vault';
import { useTheme } from '@/shared/theme';
import { ColorPicker } from '@/shared/ui';
import { section } from './styles';

export function LookSection() {
  const space = useOpenSpace();
  const { setMeta } = useSession();
  const t = useTheme();
  const [name, setName] = useState(space.meta.name);

  async function save(patch: { name?: string; accent?: string }) {
    const meta = { ...space.meta, ...patch };
    meta.name = meta.name.trim();
    if (!meta.name || (meta.name === space.meta.name && meta.accent === space.meta.accent)) return;
    await saveMeta(space, meta);
    setMeta(meta);
  }

  return (
    <>
      <Text style={[section.label, { color: t.ink }]}>Name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        onBlur={() => save({ name })}
        onSubmitEditing={() => save({ name })}
        maxLength={30}
        accessibilityLabel="Name"
        style={[section.input, { color: t.ink, backgroundColor: t.card, borderColor: t.line }]}
      />
      <Text style={[section.label, { color: t.ink, marginTop: 18 }]}>Colour</Text>
      <ColorPicker value={space.meta.accent} onChange={(accent) => save({ accent })} />
    </>
  );
}
