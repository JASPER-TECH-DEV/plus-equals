import { bus } from '@/features/events/bus';
import { store } from '@/shared/storage/store';
import { fetchServerConfig, ownBackend } from './backend/own';
import { supabaseBackend } from './backend/supabase';
import type { Backend } from './backend/types';

const syncUrl = process.env.EXPO_PUBLIC_SYNC_URL?.replace(/\/+$/, '');
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Where the own server said its data went. Read once per app start. */
const MOVED_KEY = 'sync:moved';

export const backendConfigured = !!syncUrl || (!!supabaseUrl && !!supabaseKey);

let chosen: Promise<Backend> | null = null;

/**
 * The own server wins when both are set. Once it reports that its data moved
 * to Supabase, the app goes there from its next start, with the same account.
 */
export function backend(): Promise<Backend> {
  chosen ??= (async () => {
    if (syncUrl) {
      const moved = await store.getItem(MOVED_KEY);
      if (moved) {
        const { url, anonKey } = JSON.parse(moved) as { url: string; anonKey: string };
        return supabaseBackend(url, anonKey);
      }
      fetchServerConfig(syncUrl).then(async (config) => {
        if (config?.backend === 'supabase') {
          await store.setItem(MOVED_KEY, JSON.stringify({ url: config.url, anonKey: config.anonKey }));
        }
      });
      return ownBackend(syncUrl);
    }
    if (supabaseUrl && supabaseKey) return supabaseBackend(supabaseUrl, supabaseKey);
    throw new Error('backend-not-configured');
  })();
  return chosen;
}

/** The device's anonymous account id, if it already has one. Never creates one. */
export async function currentUserId(): Promise<string | null> {
  if (!backendConfigured) return null;
  const id = await (await backend()).currentUserId();
  bus.setUserId(id);
  return id;
}

let signingIn: Promise<string | null> | null = null;

/** Creates the anonymous account on first use. The account holds no personal data. */
export function ensureUser(): Promise<string | null> {
  signingIn ??= (async () => {
    if (!backendConfigured) return null;
    const id = await (await backend()).ensureUser();
    bus.setUserId(id);
    return id;
  })().finally(() => {
    signingIn = null;
  });
  return signingIn;
}
