import type { RealtimeChannel } from '@supabase/supabase-js';
import { bus } from '@/features/events/bus';
import { eventStore } from '@/features/events/store';
import { uploadPending } from '@/features/media/media';
import { store } from '@/shared/storage/store';
import { api, Member } from './api';
import { backendConfigured, ensureUser } from './client';

export type SyncState = 'local' | 'connecting' | 'online' | 'offline';

export type SyncStatus = {
  state: SyncState;
  me: string | null;
  members: Member[];
};

const RETRY_MS = [3_000, 10_000, 30_000, 60_000];

// Sequence numbers can commit slightly out of order, so each pull looks a
// little behind the cursor; duplicates are replaced by client id.
const PULL_OVERLAP = 50;

const cursorKey = (spaceId: string) => `sync:cursor:${spaceId}`;

export async function clearSyncCursor(spaceId: string) {
  await store.removeItem(cursorKey(spaceId));
}

/** Keeps one space's local event log in step with the server while it is open. */
export class SpaceSync {
  private status: SyncStatus = { state: backendConfigured ? 'connecting' : 'local', me: null, members: [] };
  private listeners = new Set<() => void>();
  private channel: RealtimeChannel | null = null;
  private stopOutbox: (() => void) | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private failures = 0;
  private flushing: Promise<void> | null = null;
  private stopped = false;

  constructor(readonly spaceId: string) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getStatus = () => this.status;

  private set(patch: Partial<SyncStatus>) {
    this.status = { ...this.status, ...patch };
    this.listeners.forEach((l) => l());
  }

  start() {
    if (!backendConfigured) return;
    this.stopOutbox = bus.onOutbox((id) => {
      if (id === this.spaceId) this.flush().catch(() => this.scheduleRetry());
    });
    this.connect();
  }

  stop() {
    this.stopped = true;
    this.stopOutbox?.();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    if (this.channel) api.realtime().removeChannel(this.channel);
    this.channel = null;
    this.listeners.clear();
  }

  private async connect() {
    try {
      const me = await ensureUser();
      if (this.stopped) return;
      this.set({ me });
      await api.createSpace(this.spaceId);
      await this.pull();
      await this.flush();
      await this.refreshMembers();
      this.listen();
      this.failures = 0;
      this.set({ state: 'online' });
    } catch {
      this.set({ state: 'offline' });
      this.scheduleRetry();
    }
  }

  private scheduleRetry() {
    if (this.stopped || this.retryTimer) return;
    const delay = RETRY_MS[Math.min(this.failures++, RETRY_MS.length - 1)];
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      this.connect();
    }, delay);
  }

  private listen() {
    if (this.channel) return;
    const sb = api.realtime();
    this.channel = sb
      .channel(`space:${this.spaceId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'events', filter: `space_id=eq.${this.spaceId}` }, () => {
        this.pull().catch(() => this.scheduleRetry());
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'space_members', filter: `space_id=eq.${this.spaceId}` }, () => {
        this.refreshMembers().catch(() => undefined);
      })
      .subscribe((state) => {
        if (state === 'SUBSCRIBED') {
          this.set({ state: 'online' });
          this.pull().catch(() => undefined);
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
          this.set({ state: 'offline' });
        }
      });
  }

  flush(): Promise<void> {
    this.flushing ??= (async () => {
      try {
        await uploadPending(this.spaceId);
        const pending = await eventStore.pending(this.spaceId);
        if (!pending.length) return;
        const sent = await api.pushEvents(pending);
        await eventStore.put(sent);
        bus.changed(this.spaceId);
        if (pending.some((r) => !r.quiet)) api.notify(this.spaceId).catch(() => undefined);
      } finally {
        this.flushing = null;
      }
    })();
    return this.flushing;
  }

  async pull() {
    const cursor = Number((await store.getItem(cursorKey(this.spaceId))) ?? 0);
    const records = await api.pullEvents(this.spaceId, Math.max(0, cursor - PULL_OVERLAP));
    if (!records.length) return;
    await eventStore.put(records);
    const top = records[records.length - 1].seq ?? cursor;
    if (top > cursor) await store.setItem(cursorKey(this.spaceId), String(top));
    bus.changed(this.spaceId);
  }

  async refreshMembers() {
    this.set({ members: await api.members(this.spaceId) });
  }

  async markRead(seq: number) {
    const { me, members } = this.status;
    const mine = members.find((m) => m.userId === me);
    if (!mine || mine.readSeq >= seq) return;
    this.set({ members: members.map((m) => (m === mine ? { ...m, readSeq: seq } : m)) });
    await api.markRead(this.spaceId, seq);
  }
}
