import type { Keyring } from '@/features/vault/types';
import { open, seal } from '@/shared/crypto';
import type { EventRecord, Payload } from './types';

const aad = (spaceId: string, clientId: string) => `event:${spaceId}:${clientId}`;

/** Body format: "<epoch>.<sealed>". The epoch says which keyring key opens it. */
export function encodePayload(keyring: Keyring, spaceId: string, clientId: string, payload: Payload): string {
  const key = keyring.keys[keyring.epoch];
  if (!key) throw new Error('missing-key');
  return `${keyring.epoch}.${seal(key, payload, aad(spaceId, clientId))}`;
}

/** Returns null for events this keyring cannot open or that were tampered with. */
export function decodePayload(keyring: Keyring, record: EventRecord): Payload | null {
  const dot = record.body.indexOf('.');
  if (dot < 1) return null;
  const key = keyring.keys[Number(record.body.slice(0, dot))];
  if (!key) return null;
  try {
    return open<Payload>(key, record.body.slice(dot + 1), aad(record.spaceId, record.clientId));
  } catch {
    return null;
  }
}
