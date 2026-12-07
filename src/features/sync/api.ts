import type { EventRecord } from '@/features/events/types';
import { supabase } from './client';

type EventRow = {
  seq: number;
  space_id: string;
  client_id: string;
  author: string | null;
  body: string;
  quiet: boolean;
  created_at: string;
};

export type Member = { userId: string; readSeq: number; joinedAt: number };

const PAGE = 500;

function db() {
  const sb = supabase();
  if (!sb) throw new Error('backend-not-configured');
  return sb;
}

const toRecord = (row: EventRow): EventRecord => ({
  clientId: row.client_id,
  spaceId: row.space_id,
  seq: row.seq,
  author: row.author,
  body: row.body,
  createdAt: Date.parse(row.created_at),
  quiet: row.quiet,
});

async function rpc<T = void>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as T;
}

export const api = {
  createSpace: (spaceId: string) => rpc('create_space', { p_space: spaceId }),

  createInvite: (spaceId: string, tokenHash: string, ttlSeconds: number) =>
    rpc<string>('create_invite', { p_space: spaceId, p_token_hash: tokenHash, p_ttl_seconds: ttlSeconds }),

  joinSpace: (spaceId: string, token: string) => rpc('join_space', { p_space: spaceId, p_token: token }),

  markRead: (spaceId: string, seq: number) => rpc('mark_read', { p_space: spaceId, p_seq: seq }),

  removePartner: (spaceId: string) => rpc('remove_partner', { p_space: spaceId }),

  leaveSpace: (spaceId: string) => rpc<boolean>('leave_space', { p_space: spaceId }),

  unreadTotal: () => rpc<number>('unread_total'),

  registerPush: (kind: 'web' | 'expo', endpoint: string, keys?: Record<string, string>) =>
    rpc('register_push', { p_kind: kind, p_endpoint: endpoint, p_keys: keys ?? null }),

  unregisterPush: (endpoint: string) => rpc('unregister_push', { p_endpoint: endpoint }),

  /** Asks the server to ping the partner. The request names only the space. */
  async notify(spaceId: string) {
    const { error } = await db().functions.invoke('notify', { body: { space: spaceId } });
    if (error) throw error;
  },

  async members(spaceId: string): Promise<Member[]> {
    const { data, error } = await db().from('space_members').select('user_id, read_seq, joined_at').eq('space_id', spaceId);
    if (error) throw error;
    return (data ?? []).map((m) => ({ userId: m.user_id, readSeq: m.read_seq, joinedAt: Date.parse(m.joined_at) }));
  },

  async pullEvents(spaceId: string, afterSeq: number): Promise<EventRecord[]> {
    const out: EventRecord[] = [];
    let cursor = afterSeq;
    for (;;) {
      const { data, error } = await db()
        .from('events')
        .select('seq, space_id, client_id, author, body, quiet, created_at')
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

  /** Inserts events. Already-sent ones (same client id) are fetched back instead of failing. */
  async pushEvents(records: EventRecord[]): Promise<EventRecord[]> {
    if (!records.length) return [];
    const { data, error } = await db()
      .from('events')
      .upsert(
        records.map((r) => ({ space_id: r.spaceId, client_id: r.clientId, body: r.body, quiet: r.quiet })),
        { onConflict: 'client_id', ignoreDuplicates: true },
      )
      .select('seq, space_id, client_id, author, body, quiet, created_at');
    if (error) throw error;
    return ((data ?? []) as EventRow[]).map(toRecord);
  },

  storage() {
    return db().storage.from('blobs');
  },

  realtime() {
    return db();
  },
};
