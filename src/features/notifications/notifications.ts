import { api } from '@/features/sync/api';
import { backendConfigured, ensureUser } from '@/features/sync/client';
import { store } from '@/shared/storage/store';
import { pushSupport, subscribe, unsubscribe } from './push';

const ENDPOINT_KEY = 'push:endpoint';

export type AlertsState = 'on' | 'off' | 'unavailable';

export async function alertsState(): Promise<AlertsState> {
  if (!backendConfigured || pushSupport() !== 'supported') return 'unavailable';
  return (await store.getItem(ENDPOINT_KEY)) ? 'on' : 'off';
}

/** Returns false when the person declined the permission prompt. */
export async function enableAlerts(): Promise<boolean> {
  await ensureUser();
  const target = await subscribe();
  if (!target) return false;
  await api.registerPush(target.kind, target.endpoint, target.keys);
  await store.setItem(ENDPOINT_KEY, target.endpoint);
  return true;
}

export async function disableAlerts() {
  const endpoint = await store.getItem(ENDPOINT_KEY);
  if (endpoint) await api.unregisterPush(endpoint).catch(() => undefined);
  await unsubscribe();
  await store.removeItem(ENDPOINT_KEY);
}
