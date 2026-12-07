import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { section } from '@/features/spaces/settings/styles';
import { useOpenSpace } from '@/features/vault/session';
import { useTheme } from '@/shared/theme';
import { AlertsState, alertsState, disableAlerts, enableAlerts } from './notifications';

export function AlertsSection() {
  const space = useOpenSpace();
  const t = useTheme();
  const [state, setState] = useState<AlertsState | null>(null);
  const [busy, setBusy] = useState(false);
  const [declined, setDeclined] = useState(false);

  useEffect(() => {
    alertsState().then(setState);
  }, []);

  if (!state || state === 'unavailable') return null;

  async function toggle(on: boolean) {
    setBusy(true);
    try {
      if (on) {
        const granted = await enableAlerts();
        setDeclined(!granted);
        setState(granted ? 'on' : 'off');
      } else {
        await disableAlerts();
        setState('off');
      }
    } catch {
      setState(await alertsState());
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Text style={[section.heading, { color: t.ink }]}>Alerts</Text>
      <View style={[section.row, { alignItems: 'center' }]}>
        <Text style={{ flex: 1, color: t.ink, fontSize: 16 }}>Calculator alerts</Text>
        <Switch
          value={state === 'on'}
          onValueChange={toggle}
          disabled={busy}
          trackColor={{ true: space.meta.accent }}
          accessibilityLabel="Calculator alerts"
        />
      </View>
      <Text style={[section.text, { color: t.mut }]}>
        {declined
          ? 'Notifications are blocked for this app. Allow them in your phone settings first.'
          : 'When your partner adds something, this phone shows “Calculator · Calculation complete”. Nothing else is revealed. Applies to every space on this phone.'}
      </Text>
    </>
  );
}
