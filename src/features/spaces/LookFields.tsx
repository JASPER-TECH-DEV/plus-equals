import { StyleSheet, Text, TextInput } from 'react-native';
import { useTheme } from '@/shared/theme';
import { ColorPicker } from '@/shared/ui';

type Props = {
  name: string;
  accent: string;
  onName: (name: string) => void;
  onAccent: (accent: string) => void;
  onSubmit: () => void;
};

export function LookFields({ name, accent, onName, onAccent, onSubmit }: Props) {
  const t = useTheme();
  return (
    <>
      <Text style={[styles.label, { color: t.ink }]}>Name</Text>
      <Text style={[styles.hint, { color: t.mut }]}>Only you see it. Use anything that reminds you who it is with.</Text>
      <TextInput
        value={name}
        onChangeText={onName}
        placeholder="Sara"
        accessibilityLabel="Name"
        placeholderTextColor={t.mut}
        maxLength={30}
        returnKeyType="done"
        onSubmitEditing={onSubmit}
        style={[styles.input, { color: t.ink, backgroundColor: t.card, borderColor: t.line }]}
      />
      <Text style={[styles.label, { color: t.ink }]}>Colour</Text>
      <ColorPicker value={accent} onChange={onAccent} />
    </>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 14, fontWeight: '600', marginTop: 20, marginBottom: 4 },
  hint: { fontSize: 13, marginBottom: 8 },
  input: { height: 50, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
});
