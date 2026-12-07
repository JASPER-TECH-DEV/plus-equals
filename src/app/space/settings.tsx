import { useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { EquationEditor } from '@/components/Equation';
import { Btn, Header, IconBtn } from '@/components/ui';
import { CODE_RE } from '@/lib/calc';
import { cleanTerms, UNKNOWN } from '@/lib/equation';
import { useSession } from '@/lib/session';
import { ACCENTS, useTheme } from '@/lib/theme';
import { changeCode, deleteSpace, updateMeta } from '@/lib/vault';

export default function Settings() {
  const { space, lock, setMeta } = useSession();
  const router = useRouter();
  const t = useTheme();
  const [name, setName] = useState(space?.meta.name ?? '');
  const [result, setResult] = useState(space?.meta.result && space.meta.result !== UNKNOWN ? space.meta.result : '');
  const [code, setCode] = useState('');
  const [code2, setCode2] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);

  if (!space) return null;
  const sp = space;
  const ac = sp.meta.accent;

  async function saveLook(patch: { accent?: string } = {}) {
    const terms = cleanTerms(name, result);
    if (!terms.name) return; // keep the last saved name until a new one is typed
    const meta = { ...sp.meta, ...terms, ...patch };
    if (meta.name === sp.meta.name && meta.result === sp.meta.result && meta.accent === sp.meta.accent) return;
    await updateMeta(sp, meta);
    setMeta(meta);
  }

  async function onChangeCode() {
    setMsg('');
    if (!CODE_RE.test(code)) return setMsg('Use 4 to 12 digits.');
    if (code !== code2) return setMsg('The two codes do not match.');
    setBusy(true);
    const r = await changeCode(sp, code);
    setBusy(false);
    if (r === 'taken') return setMsg('Another space already uses that code.');
    setCode('');
    setCode2('');
    setMsg('Code changed. The old code no longer opens this space.');
  }

  async function onDelete() {
    if (!armed) return setArmed(true);
    await deleteSpace(sp.id);
    lock();
  }

  const input = [s.input, { color: t.ink, backgroundColor: t.card, borderColor: t.line }];
  return (
    <SafeAreaView style={[s.root, { backgroundColor: t.bg }]}>
      <Header left={<IconBtn name="chevron-back" label="Back" onPress={() => router.back()} color={ac} />} title="Space settings" />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
          <Text style={[s.label, { color: t.ink }]}>Equation</Text>
          <EquationEditor
            name={name}
            result={result}
            onName={setName}
            onResult={setResult}
            accent={ac}
            onBlur={() => saveLook()}
            onSubmit={() => saveLook()}
          />
          <Text style={[s.p, { color: t.mut }]}>The answer can change as things do. Leave it empty for a question mark.</Text>

          <Text style={[s.label, { color: t.ink }]}>Colour</Text>
          <View style={s.swatches}>
            {ACCENTS.map((c) => (
              <Pressable
                key={c}
                onPress={() => saveLook({ accent: c })}
                accessibilityRole="radio"
                accessibilityState={{ checked: ac === c }}
                accessibilityLabel={`Colour ${c}`}
                style={[s.swatch, { backgroundColor: c, borderColor: ac === c ? t.ink : 'transparent' }]}
              />
            ))}
          </View>

          <Text style={[s.h, { color: t.ink }]}>Change code</Text>
          <Text style={[s.p, { color: t.mut }]}>Your content stays; only the key that unlocks it is re-encrypted.</Text>
          <TextInput value={code} onChangeText={(v) => setCode(v.replace(/\D/g, ''))} placeholder="New code" placeholderTextColor={t.mut} keyboardType="number-pad" secureTextEntry maxLength={12} style={input} />
          <TextInput value={code2} onChangeText={(v) => setCode2(v.replace(/\D/g, ''))} placeholder="Repeat new code" placeholderTextColor={t.mut} keyboardType="number-pad" secureTextEntry maxLength={12} style={[...input, { marginTop: 8 }]} />
          {!!msg && <Text style={[s.p, { color: msg.startsWith('Code changed') ? ac : t.danger, marginTop: 8 }]}>{msg}</Text>}
          <View style={s.row}><Btn label={busy ? 'Saving…' : 'Change code'} onPress={onChangeCode} primary color={ac} disabled={busy} /></View>

          <Text style={[s.h, { color: t.ink }]}>Delete space</Text>
          <Text style={[s.p, { color: t.mut }]}>Removes every note in this space from this phone. This cannot be undone.</Text>
          <View style={s.row}><Btn label={armed ? 'Tap again to delete forever' : 'Delete space'} onPress={onDelete} danger primary={armed} /></View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  body: { padding: 20, paddingBottom: 40, maxWidth: 560, width: '100%', alignSelf: 'center' },
  label: { fontSize: 14, fontWeight: '600', marginTop: 10, marginBottom: 6 },
  input: { height: 50, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, fontSize: 16 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 40, height: 40, borderRadius: 20, borderWidth: 3 },
  h: { fontSize: 20, fontWeight: '700', marginTop: 30 },
  p: { fontSize: 14, marginTop: 4, marginBottom: 10, lineHeight: 20 },
  row: { flexDirection: 'row', marginTop: 12 },
});
