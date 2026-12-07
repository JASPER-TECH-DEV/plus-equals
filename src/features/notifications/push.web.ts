import { fromBase64Url } from '@/shared/bytes';
import type { PushSupport, PushTarget } from './push.types';

const VAPID_PUBLIC_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY;

export function pushSupport(): PushSupport {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
  return VAPID_PUBLIC_KEY ? 'supported' : 'not-configured';
}

export async function subscribe(): Promise<PushTarget | null> {
  if ((await Notification.requestPermission()) !== 'granted') return null;
  const registration = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const subscription =
    (await registration.pushManager.getSubscription()) ??
    (await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(VAPID_PUBLIC_KEY!).slice().buffer }));
  const json = subscription.toJSON();
  return { kind: 'web', endpoint: subscription.endpoint, keys: json.keys as Record<string, string> };
}

export async function unsubscribe() {
  const registration = await navigator.serviceWorker.getRegistration('/sw.js');
  await (await registration?.pushManager.getSubscription())?.unsubscribe();
}
