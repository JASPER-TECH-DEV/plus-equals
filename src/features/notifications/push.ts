import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, AndroidNotificationVisibility } from 'expo-notifications';
import { Platform } from 'react-native';
import type { PushSupport, PushTarget } from './push.types';

const CHANNEL = 'calc';

const projectId = (): string | undefined => Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;

export function pushSupport(): PushSupport {
  if (!Device.isDevice) return 'unsupported';
  return projectId() ? 'supported' : 'not-configured';
}

/** Returns null when the person declines. */
export async function subscribe(): Promise<PushTarget | null> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Calculator',
      importance: AndroidImportance.DEFAULT,
      showBadge: false,
      lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
    });
  }
  const current = await Notifications.getPermissionsAsync();
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!granted) return null;
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
  return { kind: 'expo', endpoint: data };
}

export async function unsubscribe() {
  await Notifications.unregisterForNotificationsAsync().catch(() => undefined);
}
