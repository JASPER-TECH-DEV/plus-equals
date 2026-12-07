/** An encrypted file stored on the server. Its key travels only inside an encrypted event. */
export type MediaRef = {
  path: string;
  key: string;
  mime: string;
  size: number;
  name?: string;
  width?: number;
  height?: number;
  durationMs?: number;
};

export type Payload =
  | { t: 'msg'; id: string; text?: string; media?: MediaRef; kind?: 'photo' | 'voice' | 'file'; replyTo?: string }
  | { t: 'msg.del'; id: string }
  | { t: 'msg.edit'; id: string; text: string }
  | { t: 'msg.react'; id: string; emoji: string | null }
  | { t: 'note.put'; id: string; title: string; body: string }
  | { t: 'note.del'; id: string }
  | { t: 'photo.add'; id: string; media: MediaRef; caption?: string }
  | { t: 'photo.del'; id: string }
  | { t: 'file.add'; id: string; media: MediaRef }
  | { t: 'file.del'; id: string }
  | { t: 'open' };

export type PayloadType = Payload['t'];

/** Housekeeping events: kept out of unread counts and notifications. */
export const QUIET: ReadonlySet<PayloadType> = new Set(['open', 'msg.del']);

/** How an event is stored, locally and on the server. The body is opaque ciphertext. */
export type EventRecord = {
  clientId: string;
  spaceId: string;
  /** Server order. Null until the server has accepted the event. */
  seq: number | null;
  /** Server user id of the sender. Null for this device's events that are not synced yet. */
  author: string | null;
  body: string;
  createdAt: number;
  quiet: boolean;
};

export type SpaceEvent = {
  clientId: string;
  seq: number | null;
  mine: boolean;
  author: string | null;
  at: number;
  payload: Payload;
};
