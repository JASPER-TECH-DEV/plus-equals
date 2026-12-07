// Client for the server in server/. See server/src/app.ts for the routes and
// server/src/live.ts for the socket messages.
import type { EventRecord } from '@/features/events/types';
import { store } from '@/shared/storage/store';
import { Backend, BackendError, Member, PresenceWatch, SpaceWatch } from './types';

/** The device's account on the own server. Also used to sign in after a move to Supabase. */
export const OWN_ACCOUNT_KEY = 'sync.account';

type Account = { id: string; secret: string };

type EventJson = {
  seq: number;
  spaceId: string;
  clientId: string;
  author: string | null;
  body: string;
  quiet: boolean;
  createdAt: string;
};

export type ServerConfig = { backend: 'own' } | { backend: 'supabase'; url: string; anonKey: string };

const PAGE = 500;
const PUSH_BATCH = 100;
const REFRESH_EARLY_MS = 60_000;
const RECONNECT_MS = [1_000, 3_000, 10_000, 30_000];

const toRecord = (e: EventJson): EventRecord => ({
  clientId: e.clientId,
  spaceId: e.spaceId,
  seq: e.seq,
  author: e.author,
  body: e.body,
  createdAt: Date.parse(e.createdAt),
  quiet: e.quiet,
});

const splitPath = (path: string) => {
  const [space, id] = path.split('/');
  return { space, id };
};

export async function fetchServerConfig(baseUrl: string): Promise<ServerConfig | null> {
  try {
    const res = await fetch(`${baseUrl}/v1/config`);
    return res.ok ? ((await res.json()) as ServerConfig) : null;
  } catch {
    return null;
  }
}

export function ownBackend(baseUrl: string): Backend {
  let account: Account | null = null;
  let session: { token: string; expiresAt: number } | null = null;
  let signingIn: Promise<string> | null = null;

  async function loadAccount(): Promise<Account | null> {
    if (account) return account;
    const saved = await store.getSecret(OWN_ACCOUNT_KEY);
    account = saved ? (JSON.parse(saved) as Account) : null;
    return account;
  }

  async function send(method: string, path: string, init: { token?: string; json?: unknown; bytes?: Uint8Array } = {}) {
    const headers: Record<string, string> = {};
    if (init.token) headers.Authorization = `Bearer ${init.token}`;
    let body: BodyInit | undefined;
    if (init.bytes) {
      headers['Content-Type'] = 'application/octet-stream';
      body = init.bytes.slice().buffer;
    } else if (init.json !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(init.json);
    }
    const res = await fetch(`${baseUrl}${path}`, { method, headers, body });
    if (!res.ok) {
      const error = (await res.json().catch(() => ({}))) as { code?: string; message?: string };
      throw Object.assign(new BackendError(error.message ?? `http ${res.status}`, error.code), { status: res.status });
    }
    return res;
  }

  /** A valid session token, signing in again shortly before the old one runs out. */
  function token(): Promise<string> {
    if (session && session.expiresAt - Date.now() > REFRESH_EARLY_MS) return Promise.resolve(session.token);
    signingIn ??= (async () => {
      const acc = await loadAccount();
      if (!acc) throw new BackendError('not signed in', '28000');
      const res = await send('POST', '/v1/session', { json: acc });
      const { token: t, expiresAt } = (await res.json()) as { token: string; expiresAt: string };
      session = { token: t, expiresAt: Date.parse(expiresAt) };
      return t;
    })().finally(() => {
      signingIn = null;
    });
    return signingIn;
  }

  async function call<T>(method: string, path: string, json?: unknown): Promise<T> {
    const res = await send(method, path, { token: await token(), json });
    return (await res.json()) as T;
  }

  const live = new LiveSocket(baseUrl.replace(/^http/, 'ws') + '/v1/live', token);

  return {
    async currentUserId() {
      return (await loadAccount())?.id ?? null;
    },

    async ensureUser() {
      const existing = await loadAccount();
      if (existing) return existing.id;
      const res = await send('POST', '/v1/accounts');
      const created = (await res.json()) as Account;
      await store.setSecret(OWN_ACCOUNT_KEY, JSON.stringify(created));
      account = created;
      return created.id;
    },

    createSpace: (spaceId) => call('POST', `/v1/spaces/${spaceId}`),
    async createInvite(spaceId, tokenHash, ttlSeconds) {
      const { expiresAt } = await call<{ expiresAt: string }>('POST', `/v1/spaces/${spaceId}/invites`, { tokenHash, ttlSeconds });
      return expiresAt;
    },
    joinSpace: (spaceId, t) => call('POST', `/v1/spaces/${spaceId}/join`, { token: t }),
    markRead: (spaceId, seq) => call('POST', `/v1/spaces/${spaceId}/read`, { seq }),
    removePartner: (spaceId) => call('POST', `/v1/spaces/${spaceId}/remove-partner`),
    async leaveSpace(spaceId) {
      return (await call<{ deleted: boolean }>('POST', `/v1/spaces/${spaceId}/leave`)).deleted;
    },
    async unreadTotal() {
      return (await call<{ total: number }>('GET', '/v1/unread')).total;
    },
    async members(spaceId): Promise<Member[]> {
      const rows = await call<{ userId: string; readSeq: number; joinedAt: string }[]>('GET', `/v1/spaces/${spaceId}/members`);
      return rows.map((m) => ({ ...m, joinedAt: Date.parse(m.joinedAt) }));
    },

    async pullEvents(spaceId, afterSeq) {
      const out: EventRecord[] = [];
      let cursor = afterSeq;
      for (;;) {
        const rows = await call<EventJson[]>('GET', `/v1/spaces/${spaceId}/events?after=${cursor}&limit=${PAGE}`);
        out.push(...rows.map(toRecord));
        if (rows.length < PAGE) return out;
        cursor = rows[rows.length - 1].seq;
      }
    },

    async pushEvents(records) {
      const out: EventRecord[] = [];
      for (let i = 0; i < records.length; i += PUSH_BATCH) {
        const events = records
          .slice(i, i + PUSH_BATCH)
          .map((r) => ({ spaceId: r.spaceId, clientId: r.clientId, body: r.body, quiet: r.quiet }));
        out.push(...(await call<EventJson[]>('POST', '/v1/events', { events })).map(toRecord));
      }
      return out;
    },

    registerPush: (kind, endpoint, keys) => call('POST', '/v1/push', { kind, endpoint, keys: keys ?? null }),
    unregisterPush: (endpoint) => call('DELETE', '/v1/push', { endpoint }),
    notify: (spaceId) => call('POST', `/v1/spaces/${spaceId}/notify`),

    async uploadFile(path, sealed) {
      const { space, id } = splitPath(path);
      try {
        await send('PUT', `/v1/blobs/${space}/${id}`, { token: await token(), bytes: sealed });
      } catch (e) {
        if ((e as { status?: number }).status !== 409) throw e;
      }
    },

    async downloadFile(path) {
      const { space, id } = splitPath(path);
      try {
        const res = await send('GET', `/v1/blobs/${space}/${id}`, { token: await token() });
        return new Uint8Array(await res.arrayBuffer());
      } catch {
        throw new BackendError('media-unavailable');
      }
    },

    async removeFiles(paths) {
      for (const path of paths) {
        const { space, id } = splitPath(path);
        await call('DELETE', `/v1/blobs/${space}/${id}`);
      }
    },

    async listFiles(spaceId) {
      const { names } = await call<{ names: string[] }>('GET', `/v1/blobs/${spaceId}`);
      return names.map((n) => `${spaceId}/${n}`);
    },

    watchSpace: (spaceId, watch) => live.watchSpace(spaceId, watch),
    watchUnread: (onChange) => live.watchUnread(onChange),
    presence: (topic, _me, watch) => live.presence(topic, watch),
  };
}

type ServerMessage = { t: string; space?: string; topic?: string; online?: boolean; on?: boolean };

/**
 * One socket per device for every open screen. It connects while anything is
 * listening, signs in, restores what it was listening to after a reconnect,
 * and closes when nothing is left.
 */
class LiveSocket {
  private ws: WebSocket | null = null;
  private ready = false;
  private failures = 0;
  private retry: ReturnType<typeof setTimeout> | null = null;
  private readonly spaces = new Map<string, Set<SpaceWatch>>();
  private readonly unread = new Set<() => void>();
  private readonly topics = new Map<string, Set<PresenceWatch>>();

  constructor(
    private readonly url: string,
    private readonly token: () => Promise<string>,
  ) {}

  watchSpace(spaceId: string, watch: SpaceWatch) {
    const set = this.spaces.get(spaceId) ?? new Set();
    this.spaces.set(spaceId, set);
    set.add(watch);
    if (set.size === 1) this.post({ t: 'sub', space: spaceId });
    if (this.ready) watch.onState(true);
    this.open();
    return () => {
      set.delete(watch);
      if (set.size) return;
      this.spaces.delete(spaceId);
      this.post({ t: 'unsub', space: spaceId });
      this.closeIfIdle();
    };
  }

  watchUnread(onChange: () => void) {
    this.unread.add(onChange);
    if (this.unread.size === 1) this.post({ t: 'unread' });
    this.open();
    return () => {
      this.unread.delete(onChange);
      this.closeIfIdle();
    };
  }

  presence(topic: string, watch: PresenceWatch) {
    const set = this.topics.get(topic) ?? new Set();
    this.topics.set(topic, set);
    set.add(watch);
    if (set.size === 1) this.post({ t: 'join', topic });
    this.open();
    return {
      typing: (on: boolean) => this.post({ t: 'typing', topic, on }),
      stop: () => {
        set.delete(watch);
        if (set.size) return;
        this.topics.delete(topic);
        this.post({ t: 'leave', topic });
        this.closeIfIdle();
      },
    };
  }

  private get idle() {
    return !this.spaces.size && !this.unread.size && !this.topics.size;
  }

  private post(msg: object) {
    if (this.ready) this.ws?.send(JSON.stringify(msg));
  }

  private open() {
    if (this.ws || this.retry) return;
    const ws = new WebSocket(this.url);
    this.ws = ws;
    ws.onopen = () => {
      this.token()
        .then((token) => ws.send(JSON.stringify({ t: 'auth', token })))
        .catch(() => ws.close());
    };
    ws.onmessage = (e) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(e.data));
      } catch {
        return;
      }
      this.receive(msg);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      const wasReady = this.ready;
      this.ws = null;
      this.ready = false;
      if (wasReady) this.spaces.forEach((set) => set.forEach((w) => w.onState(false)));
      this.topics.forEach((set) => set.forEach((w) => w.onOnline(false)));
      if (this.idle) return;
      const delay = RECONNECT_MS[Math.min(this.failures++, RECONNECT_MS.length - 1)];
      this.retry = setTimeout(() => {
        this.retry = null;
        if (!this.idle) this.open();
      }, delay);
    };
  }

  private closeIfIdle() {
    if (!this.idle) return;
    const ws = this.ws;
    this.ws = null;
    this.ready = false;
    ws?.close();
  }

  private receive(msg: ServerMessage) {
    switch (msg.t) {
      case 'ready':
        this.ready = true;
        this.failures = 0;
        // Everything is listened to again after a reconnect, and fetched again
        // in case something was missed while the socket was down.
        this.spaces.forEach((set, space) => {
          this.post({ t: 'sub', space });
          set.forEach((w) => w.onState(true));
        });
        if (this.unread.size) this.post({ t: 'unread' });
        this.topics.forEach((_, topic) => this.post({ t: 'join', topic }));
        this.unread.forEach((fn) => fn());
        return;
      case 'events':
        this.spaces.get(msg.space ?? '')?.forEach((w) => w.onEvents());
        return;
      case 'members':
        this.spaces.get(msg.space ?? '')?.forEach((w) => w.onMembers());
        return;
      case 'unread':
        this.unread.forEach((fn) => fn());
        return;
      case 'presence':
        this.topics.get(msg.topic ?? '')?.forEach((w) => w.onOnline(!!msg.online));
        return;
      case 'typing':
        this.topics.get(msg.topic ?? '')?.forEach((w) => w.onTyping(!!msg.on));
        return;
    }
  }
}
