import * as ExpoCrypto from 'expo-crypto';
import type { Keyring } from '@/features/vault/types';
import { bus } from './bus';
import { decodePayload, encodePayload } from './codec';
import { eventStore } from './store';
import type { EventStore } from './store/types';
import { EventRecord, Payload, QUIET, SpaceEvent } from './types';

export type Snapshot = { events: SpaceEvent[]; ready: boolean };

/** Loads, decrypts and appends to one space's event log, outside of React. */
export class SpaceRepository {
  private snapshot: Snapshot = { events: [], ready: false };
  private listeners = new Set<() => void>();
  private decoded = new Map<string, Payload | null>();
  private unsubscribers: (() => void)[] = [];

  constructor(
    readonly spaceId: string,
    private readonly keyring: Keyring,
    private readonly store: EventStore = eventStore,
  ) {}

  start() {
    this.unsubscribers = [
      bus.onChanged((id) => {
        if (id === this.spaceId) this.load();
      }),
      bus.onUserChanged(() => this.load()),
    ];
    this.load();
  }

  stop() {
    this.unsubscribers.forEach((u) => u());
    this.listeners.clear();
    this.decoded.clear();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getSnapshot = () => this.snapshot;

  async load() {
    const records = await this.store.list(this.spaceId);
    const me = bus.userId;
    const events: SpaceEvent[] = [];
    for (const r of records) {
      if (!this.decoded.has(r.clientId)) this.decoded.set(r.clientId, decodePayload(this.keyring, r));
      const payload = this.decoded.get(r.clientId);
      if (!payload) continue;
      events.push({
        clientId: r.clientId,
        seq: r.seq,
        author: r.author,
        mine: r.author === null || r.author === me,
        at: r.createdAt,
        payload,
      });
    }
    this.snapshot = { events, ready: true };
    this.listeners.forEach((l) => l());
  }

  async emit(payload: Payload) {
    const clientId = ExpoCrypto.randomUUID();
    const record: EventRecord = {
      clientId,
      spaceId: this.spaceId,
      seq: null,
      author: null,
      body: encodePayload(this.keyring, this.spaceId, clientId, payload),
      createdAt: Date.now(),
      quiet: QUIET.has(payload.t),
    };
    await this.store.put([record]);
    await this.load();
    bus.outbox(this.spaceId);
  }
}
