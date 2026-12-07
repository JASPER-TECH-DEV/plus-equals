import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { backendConfigured } from '@/features/sync/client';
import { useSync } from '@/features/sync/SyncProvider';
import { useOpenSpace } from '@/features/vault/session';
import { useTheme } from '@/shared/theme';
import { formatDuration } from '@/shared/time';
import { Button, Header, IconButton } from '@/shared/ui';
import { createInvite } from './pairing';
import { QrCode } from './QrCode';

const CLIPBOARD_CLEAR_MS = 60_000;

type InviteState = { status: 'loading' } | { status: 'ready'; text: string; expiresAt: number } | { status: 'error' };

export function InviteScreen() {
  const space = useOpenSpace();
  const { partner } = useSync();
  const router = useRouter();
  const t = useTheme();
  const [invite, setInvite] = useState<InviteState>({ status: 'loading' });
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    createInvite(space)
      .then((r) => setInvite({ status: 'ready', ...r }))
      .catch(() => setInvite({ status: 'error' }));
  }, [space]);

  function generate() {
    setInvite({ status: 'loading' });
    load();
  }

  useEffect(() => {
    if (backendConfigured && !partner) load();
  }, [load, partner]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  async function copy(text: string) {
    await Clipboard.setStringAsync(text);
    setCopied(true);
    setTimeout(() => {
      Clipboard.setStringAsync('').catch(() => undefined);
      setCopied(false);
    }, CLIPBOARD_CLEAR_MS);
  }

  const accent = space.meta.accent;
  const left = invite.status === 'ready' ? invite.expiresAt - now : 0;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: t.bg }]}>
      <Header title="Invite partner" left={<IconButton name="chevron-back" label="Back" onPress={() => router.back()} color={accent} />} />
      <ScrollView contentContainerStyle={styles.body}>
        {!backendConfigured ? (
          <Message icon="cloud-offline-outline" title="Sharing is not set up" text="This build has no server configured, so spaces stay on this phone." />
        ) : partner ? (
          <Message icon="checkmark-circle" color={accent} title="Connected" text={`${space.meta.name} is in this space. Everything you add now syncs between you.`} />
        ) : invite.status === 'loading' ? (
          <ActivityIndicator style={{ marginTop: 60 }} color={accent} />
        ) : invite.status === 'error' ? (
          <>
            <Message icon="cloud-offline-outline" title="No connection" text="Connect to the internet to create an invite." />
            <View style={styles.row}>
              <Button label="Try again" onPress={generate} primary color={accent} />
            </View>
          </>
        ) : left <= 0 ? (
          <>
            <Message icon="time-outline" title="Invite expired" text="Make a new one when your partner is next to you." />
            <View style={styles.row}>
              <Button label="New invite" onPress={generate} primary color={accent} />
            </View>
          </>
        ) : (
          <>
            <Text style={[styles.lead, { color: t.ink }]}>Ask {space.meta.name} to open their calculator, type a new code, hold =, choose Join, and scan this.</Text>
            <View style={styles.qr}>
              <QrCode value={invite.text} size={260} />
            </View>
            <Text style={[styles.small, { color: t.mut }]}>Expires in {formatDuration(left)} · works once</Text>
            <Text style={[styles.warn, { color: t.mut, borderColor: t.line }]}>
              This code holds the key to the space. Show it in person only. Don&apos;t screenshot it or send it in other apps.
            </Text>
            <View style={styles.row}>
              <Button label={copied ? 'Copied for 1 minute' : 'Copy as text'} onPress={() => copy(invite.text)} />
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function Message({ icon, title, text, color }: { icon: keyof typeof Ionicons.glyphMap; title: string; text: string; color?: string }) {
  const t = useTheme();
  return (
    <View style={styles.message}>
      <Ionicons name={icon} size={48} color={color ?? t.mut} />
      <Text style={[styles.title, { color: t.ink }]}>{title}</Text>
      <Text style={[styles.text, { color: t.mut }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { padding: 22, paddingBottom: 40, maxWidth: 520, width: '100%', alignSelf: 'center', alignItems: 'stretch' },
  lead: { fontSize: 16, lineHeight: 22, textAlign: 'center' },
  qr: { alignItems: 'center', marginVertical: 22 },
  small: { fontSize: 13, textAlign: 'center' },
  warn: { fontSize: 13, lineHeight: 19, marginTop: 18, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14, textAlign: 'center' },
  row: { flexDirection: 'row', marginTop: 18 },
  message: { alignItems: 'center', gap: 8, marginTop: 40 },
  title: { fontSize: 20, fontWeight: '700' },
  text: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
});
