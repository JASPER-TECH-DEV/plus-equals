import type { Keyring } from '@/features/vault/types';
import { fromBase64, toBase64Url } from '@/shared/bytes';
import { randomBytes, sha256Hex } from '@/shared/crypto';

export const INVITE_TTL_SECONDS = 10 * 60;

const PREFIX = 'pe1';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type Invite = { spaceId: string; token: string; keyring: Keyring };

export function newInviteToken() {
  const token = toBase64Url(randomBytes(16));
  return { token, hash: sha256Hex(token) };
}

/**
 * "pe1.<space id>.<token>.<epoch>:<key>,…". It holds the space keys, so it is
 * shown as a QR code for the partner to scan in person and expires quickly.
 */
export function encodeInvite({ spaceId, token, keyring }: Invite): string {
  const keys = Object.entries(keyring.keys)
    .map(([epoch, key]) => `${epoch}:${toBase64Url(key)}`)
    .join(',');
  return [PREFIX, spaceId, token, keys].join('.');
}

export function decodeInvite(text: string): Invite | null {
  const parts = text.trim().split('.');
  if (parts.length !== 4 || parts[0] !== PREFIX) return null;
  const [, spaceId, token, keyList] = parts;
  if (!UUID.test(spaceId) || !/^[A-Za-z0-9_-]{16,64}$/.test(token)) return null;

  const keys: Record<number, Uint8Array> = {};
  for (const item of keyList.split(',')) {
    const [epoch, b64] = item.split(':');
    const n = Number(epoch);
    if (!Number.isInteger(n) || n < 0 || !b64) return null;
    const key = fromBase64(b64);
    if (key.length !== 32) return null;
    keys[n] = key;
  }
  const epochs = Object.keys(keys).map(Number);
  if (!epochs.length) return null;
  return { spaceId, token, keyring: { epoch: Math.max(...epochs), keys } };
}
