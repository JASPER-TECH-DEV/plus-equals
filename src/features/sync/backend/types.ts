import type { EventRecord } from '@/features/events/types';

export type Member = { userId: string; readSeq: number; joinedAt: number };

export type Unsubscribe = () => void;

export type SpaceWatch = {
  onEvents(): void;
  onMembers(): void;
  onState(online: boolean): void;
};

export type PresenceWatch = {
  onOnline(online: boolean): void;
  onTyping(on: boolean): void;
};

export type PresenceLink = {
  typing(on: boolean): void;
  stop(): void;
};

/**
 * Everything the app needs from a sync server. Both implementations keep the
 * same rules and error codes (Postgres ones: 42501, P0001, P0002, 23505), so
 * nothing above this layer knows which one is in use.
 */
export interface Backend {
  /** The device's account id, if it already has one. Never creates one. */
  currentUserId(): Promise<string | null>;
  /** Creates the anonymous account on first use. */
  ensureUser(): Promise<string | null>;

  createSpace(spaceId: string): Promise<void>;
  /** Returns when the invite expires, as an ISO date. */
  createInvite(spaceId: string, tokenHash: string, ttlSeconds: number): Promise<string>;
  joinSpace(spaceId: string, token: string): Promise<void>;
  markRead(spaceId: string, seq: number): Promise<void>;
  removePartner(spaceId: string): Promise<void>;
  /** True when the caller was the last member and the space is gone. */
  leaveSpace(spaceId: string): Promise<boolean>;
  unreadTotal(): Promise<number>;
  members(spaceId: string): Promise<Member[]>;

  pullEvents(spaceId: string, afterSeq: number): Promise<EventRecord[]>;
  /** Returns only the events the server did not have yet. */
  pushEvents(records: EventRecord[]): Promise<EventRecord[]>;

  registerPush(kind: 'web' | 'expo', endpoint: string, keys?: Record<string, string>): Promise<void>;
  unregisterPush(endpoint: string): Promise<void>;
  /** Asks the server to ping the partner. The request names only the space. */
  notify(spaceId: string): Promise<void>;

  /** Paths are "<space id>/<file id>". Uploading a file that is already there is not an error. */
  uploadFile(path: string, sealed: Uint8Array): Promise<void>;
  downloadFile(path: string): Promise<Uint8Array>;
  removeFiles(paths: string[]): Promise<void>;
  listFiles(spaceId: string): Promise<string[]>;

  watchSpace(spaceId: string, watch: SpaceWatch): Unsubscribe;
  /** Called whenever something may have changed the unread total. */
  watchUnread(onChange: () => void): Unsubscribe;
  presence(topic: string, me: string, watch: PresenceWatch): PresenceLink;
}

export class BackendError extends Error {
  constructor(
    message: string,
    readonly code?: string,
  ) {
    super(message);
  }
}
