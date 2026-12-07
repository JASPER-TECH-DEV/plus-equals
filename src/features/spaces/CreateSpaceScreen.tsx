import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackToCalculator } from '@/features/vault/BackToCalculator';
import { useSession } from '@/features/vault/session';
import { createSpace } from '@/features/vault/vault';
import { ACCENTS, useTheme } from '@/shared/theme';
import { Button, ColorPicker } from '@/shared/ui';

export function CreateSpaceScreen() {
  const { space, pendingCode, open, setPendingCode } = useSession();
  const router = useRouter();
  const t = useTheme();
  const [name, setName] = useState('');
  const [accent, setAccent] = useState(ACCENTS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // open() clears the pending code while we move to the space; don't bounce back then.
  if (!pendingCode) return space ? null : <BackToCalculator />;
  const code = pendingCode;

  async function onCreate() {
    const trimmed = name.trim();
    if (!trimmed) return setError('Give the space a name.');
    setBusy(true);
    try {
      open(await createSpace(code, { name: trimmed, accent }));
      router.replace('/space');
    } catch (e) {
      setError(e instanceof Error && e.message === 'code-taken' ? 'That code already opens another space.' : 'Could not create the space. Try again.');
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: t.bg }]}>
      <StatusBar style="auto" />
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
          <Text style={[styles.h1, { color: t.ink }]}>New space</Text>
          <Text style={[styles.p, { color: t.mut }]}>Only you see this name. Use anything that reminds you who it is with.</Text>

          <Text style={[styles.label, { color: t.ink }]}>Name</Text>
          <TextInput
            value={name}
            onChangeText={(v) => {
              setName(v);
              setError('');
            }}
            placeholder="Sara"
            placeholderTextColor={t.mut}
            maxLength={30}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={onCreate}
            style={[styles.input, { color: t.ink, backgroundColor: t.card, borderColor: t.line }]}
          />

          <Text style={[styles.label, { color: t.ink }]}>Colour</Text>
          <ColorPicker value={accent} onChange={setAccent} />

          <View style={[styles.codeBox, { borderColor: t.line }]}>
            <Text style={[styles.small, { color: t.mut }]}>Opens with</Text>
            <Text style={[styles.code, { color: t.ink }]} accessibilityLabel={`Code ${code.split('').join(' ')} then equals`}>
              {code} =
            </Text>
            <Text style={[styles.small, { color: t.mut }]}>The code is never stored, so remember it.</Text>
          </View>

          {!!error && <Text style={[styles.error, { color: t.danger }]}>{error}</Text>}
          <View style={styles.buttons}>
            <Button label="Cancel" onPress={() => setPendingCode(null)} />
            <Button label={busy ? '' : 'Create'} onPress={onCreate} color={accent} primary disabled={busy}>
              {busy && <ActivityIndicator color="#fff" />}
            </Button>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  inner: { padding: 22, paddingBottom: 40, maxWidth: 520, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5, marginTop: 12 },
  p: { fontSize: 15, marginTop: 6, marginBottom: 8, lineHeight: 21 },
  label: { fontSize: 14, fontWeight: '600', marginTop: 20, marginBottom: 8 },
  input: { height: 50, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 17 },
  codeBox: { marginTop: 24, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
  small: { fontSize: 13 },
  code: { fontSize: 30, fontWeight: '300', letterSpacing: 4, marginVertical: 4 },
  error: { marginTop: 14, fontSize: 14 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 20 },
});
