import type { Keyring } from '@/features/vault/types';
import { toBase64 } from '@/shared/bytes';
import { sha256Hex } from '@/shared/crypto';
import { api } from './api';
import type { PresenceLink } from './backend/types';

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
  private link: PresenceLink | null = null;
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
    this.link = api.presence(topic(this.spaceId, this.keyring), this.me, {
      onOnline: (online) => this.set({ online, typing: online && this.state.typing }),
      onTyping: (on) => {
        if (this.typingTimer) clearTimeout(this.typingTimer);
        this.set({ typing: on });
        if (on) this.typingTimer = setTimeout(() => this.set({ typing: false }), TYPING_TTL_MS);
      },
    });
  }

  /** Throttled: at most one "typing" signal every few seconds. */
  typing(on: boolean) {
    const now = Date.now();
    if (on && now - this.lastTypingSent < TYPING_TTL_MS / 2) return;
    this.lastTypingSent = on ? now : 0;
    this.link?.typing(on);
  }

  stop() {
    if (this.typingTimer) clearTimeout(this.typingTimer);
    this.link?.stop();
    this.link = null;
    this.listeners.clear();
  }
}
