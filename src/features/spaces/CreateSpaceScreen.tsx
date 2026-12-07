import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Invite } from '@/features/pairing/invite';
import { joinWithInvite, JoinError } from '@/features/pairing/pairing';
import { ScanInvite } from '@/features/pairing/ScanInvite';
import { backendConfigured } from '@/features/sync/client';
import { BackToCalculator } from '@/features/vault/BackToCalculator';
import { useSession } from '@/features/vault/session';
import type { Unlocked } from '@/features/vault/types';
import { createSpace } from '@/features/vault/vault';
import { ACCENTS, useTheme } from '@/shared/theme';
import { Button } from '@/shared/ui';
import { LookFields } from './LookFields';
import { ModeSwitch } from './ModeSwitch';

type Mode = 'new' | 'join';

const JOIN_ERRORS: Record<JoinError, string> = {
  invalid: 'This invite has expired or was already used. Ask for a new one.',
  full: 'That space already has two people.',
  'code-taken': 'That code already opens another space. Go back and pick a different code.',
  'already-joined': 'You are already in this space on this phone.',
  offline: 'No connection. Check the internet and try again.',
};

export function CreateSpaceScreen() {
  const { space, pendingCode, open, setPendingCode } = useSession();
  const router = useRouter();
  const t = useTheme();
  const [mode, setMode] = useState<Mode>('new');
  const [invite, setInvite] = useState<Invite | null>(null);
  const [name, setName] = useState('');
  const [accent, setAccent] = useState(ACCENTS[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // open() clears the pending code while we move to the space; don't bounce back then.
  if (!pendingCode) return space ? null : <BackToCalculator />;
  const code = pendingCode;

  function enter(next: Unlocked) {
    open(next);
    router.replace('/space');
  }

  async function onSubmit() {
    const trimmed = name.trim();
    if (!trimmed) return setError('Give the space a name.');
    setBusy(true);
    setError('');
    if (mode === 'join' && invite) {
      const result = await joinWithInvite(code, invite, { name: trimmed, accent });
      if ('space' in result) return enter(result.space);
      setError(JOIN_ERRORS[result.error]);
    } else {
      try {
        return enter(await createSpace(code, { name: trimmed, accent }));
      } catch (e) {
        setError(e instanceof Error && e.message === 'code-taken' ? 'That code already opens another space.' : 'Could not create the space. Try again.');
      }
    }
    setBusy(false);
  }

  const showForm = mode === 'new' || invite;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: t.bg }]}>
      <StatusBar style="auto" />
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.inner} keyboardShouldPersistTaps="handled">
          <Text style={[styles.h1, { color: t.ink }]}>{mode === 'new' ? 'New space' : 'Join a space'}</Text>
          {backendConfigured && (
            <ModeSwitch
              value={mode}
              accent={accent}
              options={[
                { value: 'new', label: 'Start new' },
                { value: 'join', label: 'Join partner' },
              ]}
              onChange={(m) => {
                setMode(m);
                setError('');
              }}
            />
          )}

          {mode === 'join' && !invite && <ScanInvite accent={accent} onInvite={setInvite} />}
          {mode === 'join' && invite && <Text style={[styles.p, { color: t.mut }]}>Invite found. Now name the space on your side.</Text>}

          {showForm && (
            <LookFields
              name={name}
              accent={accent}
              onName={(v) => {
                setName(v);
                setError('');
              }}
              onAccent={setAccent}
              onSubmit={onSubmit}
            />
          )}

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
            {showForm && (
              <Button label={busy ? '' : mode === 'new' ? 'Create' : 'Join'} onPress={onSubmit} color={accent} primary disabled={busy}>
                {busy && <ActivityIndicator color="#fff" />}
              </Button>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  inner: { padding: 22, paddingBottom: 40, maxWidth: 520, width: '100%', alignSelf: 'center', gap: 4 },
  h1: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5, marginTop: 12, marginBottom: 10 },
  p: { fontSize: 15, marginTop: 6, lineHeight: 21 },
  codeBox: { marginTop: 24, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
  small: { fontSize: 13 },
  code: { fontSize: 30, fontWeight: '300', letterSpacing: 4, marginVertical: 4 },
  error: { marginTop: 14, fontSize: 14 },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 20 },
});
