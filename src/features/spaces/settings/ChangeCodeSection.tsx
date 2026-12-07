import { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { CODE_RE } from '@/features/calculator/logic';
import { useOpenSpace } from '@/features/vault/session';
import { changeCode } from '@/features/vault/vault';
import { useTheme } from '@/shared/theme';
import { Button } from '@/shared/ui';
import { section } from './styles';

const digitsOnly = (v: string) => v.replace(/\D/g, '');

export function ChangeCodeSection() {
  const space = useOpenSpace();
  const t = useTheme();
  const [code, setCode] = useState('');
  const [repeat, setRepeat] = useState('');
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    if (!CODE_RE.test(code)) return setMessage({ text: 'Use 4 to 12 digits.', ok: false });
    if (code !== repeat) return setMessage({ text: 'The two codes do not match.', ok: false });
    setBusy(true);
    const result = await changeCode(space, code);
    setBusy(false);
    if (result === 'taken') return setMessage({ text: 'Another space already uses that code.', ok: false });
    setCode('');
    setRepeat('');
    setMessage({ text: 'Code changed. The old code no longer opens this space.', ok: true });
  }

  const input = [section.input, { color: t.ink, backgroundColor: t.card, borderColor: t.line }];
  return (
    <>
      <Text style={[section.heading, { color: t.ink }]}>Change code</Text>
      <Text style={[section.text, { color: t.mut }]}>Your content stays. Only the key that unlocks it is re-encrypted.</Text>
      <TextInput
        value={code}
        onChangeText={(v) => setCode(digitsOnly(v))}
        placeholder="New code"
        placeholderTextColor={t.mut}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={12}
        style={input}
      />
      <TextInput
        value={repeat}
        onChangeText={(v) => setRepeat(digitsOnly(v))}
        placeholder="Repeat new code"
        placeholderTextColor={t.mut}
        keyboardType="number-pad"
        secureTextEntry
        maxLength={12}
        style={[...input, { marginTop: 8 }]}
      />
      {message && <Text style={[section.text, { color: message.ok ? space.meta.accent : t.danger, marginTop: 8 }]}>{message.text}</Text>}
      <View style={section.row}>
        <Button label={busy ? 'Saving…' : 'Change code'} onPress={onSubmit} primary color={space.meta.accent} disabled={busy} />
      </View>
    </>
  );
}
