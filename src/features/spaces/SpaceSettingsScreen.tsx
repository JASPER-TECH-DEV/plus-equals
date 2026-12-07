import { useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertsSection } from '@/features/notifications/AlertsSection';
import { useOpenSpace } from '@/features/vault/session';
import { useTheme } from '@/shared/theme';
import { Header, IconButton } from '@/shared/ui';
import { ChangeCodeSection } from './settings/ChangeCodeSection';
import { DangerSection } from './settings/DangerSection';
import { LookSection } from './settings/LookSection';
import { PartnerSection } from './settings/PartnerSection';

export function SpaceSettingsScreen() {
  const space = useOpenSpace();
  const router = useRouter();
  const t = useTheme();
  const accent = space.meta.accent;

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: t.bg }]}>
      <Header
        title="Space settings"
        left={<IconButton name="chevron-back" label="Back" onPress={() => router.back()} color={accent} />}
      />
      <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <LookSection />
          <PartnerSection />
          <AlertsSection />
          <ChangeCodeSection />
          <DangerSection />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { padding: 20, paddingBottom: 40, maxWidth: 560, width: '100%', alignSelf: 'center' },
});
