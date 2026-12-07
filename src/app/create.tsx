import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackToCalculator } from '@/components/BackToCalculator';
import { EquationEditor } from '@/components/Equation';
import { Btn } from '@/components/ui';
import { cleanTerms, EXAMPLES } from '@/lib/equation';
import { useSession } from '@/lib/session';
import { ACCENTS, useTheme } from '@/lib/theme';
import { createSpace } from '@/lib/vault';

export default function Create() {
  const { space, pendingCode, open, setPendingCode } = useSession();
  const router = useRouter();
  const t = useTheme();
  const [name, setName] = useState('');
  const [result, setResult] = useState('');
  const [example] = useState(() => Math.floor(Math.random() * EXAMPLES.length));
  const [accent, setAccent] = useState(ACCENTS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // open() clears pendingCode while we navigate to /space; don't bounce back then.
  if (!pendingCode) return space ? null : <BackToCalculator />;
  const code = pendingCode;

  async function onCreate() {
    const terms = cleanTerms(name, result);
    if (!terms.name) return setError('Fill in who (or what) goes after the +.');
    setBusy(true);
    try {
      const u = await createSpace(code, { ...terms, accent });
      open(u);
      router.replace('/space');
    } catch (e) {
      setError(e instanceof Error && e.message === 'code-taken' ? 'That code is already used by another space.' : 'Could not create the space. Try again.');
      setBusy(false);
    }
  }

  function onCancel() {
    setPendingCode(null); // BackToCalculator takes it from here
  }

  return (
    <SafeAreaView style={[s.root, { backgroundColor: t.bg }]}>
      <StatusBar style="auto" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.inner} keyboardShouldPersistTaps="handled">
          <Text style={[s.h1, { color: t.ink }]}>Write your equation</Text>
          <Text style={[s.p, { color: t.mut }]}>
            Who is this space with, and what do the two of you make? Leave the answer empty if you don&apos;t know yet.
          </Text>

          <EquationEditor
            name={name}
            result={result}
            onName={(v) => { setName(v); setError(''); }}
            onResult={setResult}
            accent={accent}
            example={example}
            autoFocus
            onSubmit={onCreate}
          />

          <Text style={[s.label, { color: t.ink }]}>Colour</Text>
          <View style={s.swatches}>
            {ACCENTS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setAccent(c)}
                accessibilityRole="radio"
                accessibilityState={{ checked: accent === c }}
                accessibilityLabel={`Colour ${c}`}
                style={[s.swatch, { backgroundColor: c, borderColor: accent === c ? t.ink : 'transparent' }]}
              />
            ))}
          </View>

          <View style={[s.codeBox, { borderColor: t.line }]}>
            <Text style={[s.codeLabel, { color: t.mut }]}>Opens with</Text>
            <Text style={[s.code, { color: t.ink }]} accessibilityLabel={`Code ${code.split('').join(' ')} then equals`}>{code} =</Text>
            <Text style={[s.codeLabel, { color: t.mut }]}>The code is never stored, so remember it.</Text>
          </View>

          {!!error && <Text style={[s.err, { color: t.danger }]}>{error}</Text>}
          <View style={s.btns}>
            <Btn label="Cancel" onPress={onCancel} />
            <Btn label={busy ? '' : 'Create space'} onPress={onCreate} color={accent} primary disabled={busy}>
              {busy && <ActivityIndicator color="#fff" />}
            </Btn>
          </View>
          <Text style={[s.hint, { color: t.mut }]}>
            Tip: Me + groceries = Sunday makes a good decoy if someone makes you unlock the app.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  inner: { padding: 22, paddingBottom: 40, maxWidth: 520, width: '100%', alignSelf: 'center' },
  h1: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5, marginTop: 12 },
  p: { fontSize: 15, marginTop: 6, marginBottom: 18, lineHeight: 21 },
  label: { fontSize: 14, fontWeight: '600', marginTop: 20, marginBottom: 8 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 3 },
  codeBox: { marginTop: 22, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
  codeLabel: { fontSize: 13 },
  code: { fontSize: 30, fontWeight: '300', letterSpacing: 4, marginVertical: 4 },
  err: { marginTop: 14, fontSize: 14 },
  btns: { flexDirection: 'row', gap: 10, marginTop: 20 },
  hint: { fontSize: 13, marginTop: 18, lineHeight: 18 },
});
