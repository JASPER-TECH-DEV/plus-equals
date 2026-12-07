import 'react-native-url-polyfill/auto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import type { EventRecord } from '@/features/events/types';
import { store } from '@/shared/storage/store';
import { OWN_ACCOUNT_KEY } from './own';
import { Backend, BackendError, Member } from './types';

type EventRow = {
  seq: number;
  space_id: string;
  client_id: string;
  author: string | null;
  body: string;
  quiet: boolean;
  created_at: string;
};

const PAGE = 500;
const EVENT_COLUMNS = 'seq, space_id, client_id, author, body, quiet, created_at';
const BUCKET = 'blobs';

const toRecord = (row: EventRow): EventRecord => ({
  clientId: row.client_id,
  spaceId: row.space_id,
  seq: row.seq,
  author: row.author,
  body: row.body,
  createdAt: Date.parse(row.created_at),
  quiet: row.quiet,
});

const isDuplicate = (error: { message?: string; statusCode?: string }) =>
  error.statusCode === '409' || /exists/i.test(error.message ?? '');

/**
 * Accounts copied over from the own server keep their id: they were imported
 * into Supabase Auth with this email and their old secret as the password.
 * See docs/moving-to-supabase.md.
 */
const movedEmail = (id: string) => `${id}@device.invalid`;

export function supabaseBackend(url: string, anonKey: string): Backend {
  const sb: SupabaseClient = createClient(url, anonKey, {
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

  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (state) => {
      if (state === 'active') sb.auth.startAutoRefresh();
      else sb.auth.stopAutoRefresh();
    });
  }

  async function rpc<T = void>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
    const { data, error } = await sb.rpc(fn, args);
    if (error) throw new BackendError(error.message, error.code);
    return data as T;
  }

  async function sessionUserId() {
    const { data } = await sb.auth.getSession();
    return data.session?.user.id ?? null;
  }

  async function signIn(): Promise<string | null> {
    const moved = await store.getSecret(OWN_ACCOUNT_KEY);
    if (moved) {
      const { id, secret } = JSON.parse(moved) as { id: string; secret: string };
      // No anonymous fallback: a new account would lose every space this one is in.
      const { data, error } = await sb.auth.signInWithPassword({ email: movedEmail(id), password: secret });
      if (error) throw error;
      return data.user?.id ?? null;
    }
    const { data, error } = await sb.auth.signInAnonymously();
    if (error) throw error;
    return data.user?.id ?? null;
  }

  return {
    currentUserId: sessionUserId,
    async ensureUser() {
      return (await sessionUserId()) ?? signIn();
    },

    createSpace: (spaceId) => rpc('create_space', { p_space: spaceId }),
    createInvite: (spaceId, tokenHash, ttlSeconds) =>
      rpc<string>('create_invite', { p_space: spaceId, p_token_hash: tokenHash, p_ttl_seconds: ttlSeconds }),
    joinSpace: (spaceId, token) => rpc('join_space', { p_space: spaceId, p_token: token }),
    markRead: (spaceId, seq) => rpc('mark_read', { p_space: spaceId, p_seq: seq }),
    removePartner: (spaceId) => rpc('remove_partner', { p_space: spaceId }),
    leaveSpace: (spaceId) => rpc<boolean>('leave_space', { p_space: spaceId }),
    unreadTotal: () => rpc<number>('unread_total'),
    registerPush: (kind, endpoint, keys) => rpc('register_push', { p_kind: kind, p_endpoint: endpoint, p_keys: keys ?? null }),
    unregisterPush: (endpoint) => rpc('unregister_push', { p_endpoint: endpoint }),

    async notify(spaceId) {
      const { error } = await sb.functions.invoke('notify', { body: { space: spaceId } });
      if (error) throw error;
    },

    async members(spaceId): Promise<Member[]> {
      const { data, error } = await sb.from('space_members').select('user_id, read_seq, joined_at').eq('space_id', spaceId);
      if (error) throw error;
      return (data ?? []).map((m) => ({ userId: m.user_id, readSeq: m.read_seq, joinedAt: Date.parse(m.joined_at) }));
    },

    async pullEvents(spaceId, afterSeq) {
      const out: EventRecord[] = [];
      let cursor = afterSeq;
      for (;;) {
        const { data, error } = await sb
          .from('events')
          .select(EVENT_COLUMNS)
          .eq('space_id', spaceId)
          .gt('seq', cursor)
          .order('seq')
          .limit(PAGE);
        if (error) throw error;
        const rows = (data ?? []) as EventRow[];
        out.push(...rows.map(toRecord));
        if (rows.length < PAGE) return out;
        cursor = rows[rows.length - 1].seq;
      }
    },

    async pushEvents(records) {
      if (!records.length) return [];
      const { data, error } = await sb
        .from('events')
        .upsert(
          records.map((r) => ({ space_id: r.spaceId, client_id: r.clientId, body: r.body, quiet: r.quiet })),
          { onConflict: 'client_id', ignoreDuplicates: true },
        )
        .select(EVENT_COLUMNS);
      if (error) throw error;
      return ((data ?? []) as EventRow[]).map(toRecord);
    },

    async uploadFile(path, sealed) {
      const { error } = await sb.storage
        .from(BUCKET)
        .upload(path, sealed.slice().buffer, { contentType: 'application/octet-stream' });
      if (error && !isDuplicate(error as { message?: string; statusCode?: string })) throw error;
    },

    async downloadFile(path) {
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 60);
      if (error || !data) throw error ?? new BackendError('media-unavailable');
      const res = await fetch(data.signedUrl);
      if (!res.ok) throw new BackendError('media-unavailable');
      return new Uint8Array(await res.arrayBuffer());
    },

    async removeFiles(paths) {
      if (paths.length) await sb.storage.from(BUCKET).remove(paths);
    },

    async listFiles(spaceId) {
      const { data } = await sb.storage.from(BUCKET).list(spaceId, { limit: 1000 });
      return (data ?? []).map((f) => `${spaceId}/${f.name}`);
    },

    watchSpace(spaceId, watch) {
      const channel = sb
        .channel(`space:${spaceId}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events', filter: `space_id=eq.${spaceId}` }, () =>
          watch.onEvents(),
        )
        .on('postgres_changes', { event: '*', schema: 'public', table: 'space_members', filter: `space_id=eq.${spaceId}` }, () =>
          watch.onMembers(),
        )
        .subscribe((state) => {
          if (state === 'SUBSCRIBED') watch.onState(true);
          else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') watch.onState(false);
        });
      return () => void sb.removeChannel(channel);
    },

    watchUnread(onChange) {
      const channel = sb
        .channel('unread')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events' }, () => onChange())
        .subscribe();
      return () => void sb.removeChannel(channel);
    },

    presence(topic, me, watch) {
      const channel = sb.channel(topic, { config: { presence: { key: me } } });
      channel
        .on('presence', { event: 'sync' }, () => {
          watch.onOnline(Object.keys(channel.presenceState()).some((k) => k !== me));
        })
        .on('broadcast', { event: 'typing' }, ({ payload }) => {
          if (payload?.from !== me) watch.onTyping(!!payload?.on);
        })
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') channel.track({}).catch(() => undefined);
        });
      return {
        typing: (on) => void channel.send({ type: 'broadcast', event: 'typing', payload: { from: me, on } }).catch(() => undefined),
        stop: () => void sb.removeChannel(channel),
      };
    },
  };
}
