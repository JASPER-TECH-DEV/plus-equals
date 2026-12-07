import 'react-native-url-polyfill/auto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { bus } from '@/features/events/bus';
import { store } from '@/shared/storage/store';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const backendConfigured = !!url && !!anonKey;

let client: SupabaseClient | null = null;

export function supabase(): SupabaseClient | null {
  if (!backendConfigured) return null;
  client ??= createClient(url!, anonKey!, {
    auth: {
      storage: {
        getItem: (key) => store.getItem(`auth:${key}`),
        setItem: (key, value) => store.setItem(`auth:${key}`, value),
        removeItem: (key) => store.removeItem(`auth:${key}`),
      },
      storageKey: 'pe-auth',
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  return client;
}

if (backendConfigured && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    const auth = supabase()?.auth;
    if (state === 'active') auth?.startAutoRefresh();
    else auth?.stopAutoRefresh();
  });
}

/** The device's anonymous account id, if it already has one. Never creates one. */
export async function currentUserId(): Promise<string | null> {
  const sb = supabase();
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  const id = data.session?.user.id ?? null;
  bus.setUserId(id);
  return id;
}

let signingIn: Promise<string | null> | null = null;

/** Signs in anonymously on first use. The account holds no personal data. */
export function ensureUser(): Promise<string | null> {
  signingIn ??= (async () => {
    const sb = supabase();
    if (!sb) return null;
    const existing = await currentUserId();
    if (existing) return existing;
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) throw error;
    const id = data.user?.id ?? null;
    bus.setUserId(id);
    return id;
  })().finally(() => {
    signingIn = null;
  });
  return signingIn;
}
