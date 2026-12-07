import type { RealtimeChannel } from '@supabase/supabase-js';
import type { Keyring } from '@/features/vault/types';
import { toBase64 } from '@/shared/bytes';
import { sha256Hex } from '@/shared/crypto';
import { api } from './api';

export type PresenceState = { online: boolean; typing: boolean };

const TYPING_TTL_MS = 6_000;

/**
 * The channel name comes from the first space key, so only the two partners
 * can find it and the server never learns which space is talking.
 */
function topic(spaceId: string, keyring: Keyring) {
  const first = keyring.keys[Math.min(...Object.keys(keyring.keys).map(Number))];
  return `p:${sha256Hex(`presence:${spaceId}:${toBase64(first)}`).slice(0, 40)}`;
}

/** Ephemeral "online" and "typing" signals. Nothing here is stored. */
export class Presence {
  private channel: RealtimeChannel | null = null;
  private state: PresenceState = { online: false, typing: false };
  private listeners = new Set<() => void>();
  private typingTimer: ReturnType<typeof setTimeout> | null = null;
  private lastTypingSent = 0;

  constructor(
    private readonly spaceId: string,
    private readonly keyring: Keyring,
    private readonly me: string,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  getState = () => this.state;

  private set(patch: Partial<PresenceState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((l) => l());
  }

  start() {
    const channel = api.realtime().channel(topic(this.spaceId, this.keyring), { config: { presence: { key: this.me } } });
    channel
      .on('presence', { event: 'sync' }, () => {
        const others = Object.keys(channel.presenceState()).filter((k) => k !== this.me);
        this.set({ online: others.length > 0, typing: others.length > 0 && this.state.typing });
      })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (payload?.from === this.me) return;
        if (this.typingTimer) clearTimeout(this.typingTimer);
        this.set({ typing: !!payload?.on });
        if (payload?.on) this.typingTimer = setTimeout(() => this.set({ typing: false }), TYPING_TTL_MS);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') channel.track({}).catch(() => undefined);
      });
    this.channel = channel;
  }

  /** Throttled: at most one "typing" signal every few seconds. */
  typing(on: boolean) {
    const now = Date.now();
    if (on && now - this.lastTypingSent < TYPING_TTL_MS / 2) return;
    this.lastTypingSent = on ? now : 0;
    this.channel?.send({ type: 'broadcast', event: 'typing', payload: { from: this.me, on } }).catch(() => undefined);
  }

  stop() {
    if (this.typingTimer) clearTimeout(this.typingTimer);
    if (this.channel) api.realtime().removeChannel(this.channel);
    this.channel = null;
    this.listeners.clear();
  }
}
