import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { hmac } from '@noble/hashes/hmac.js';
import { scrypt } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';
import * as ExpoCrypto from 'expo-crypto';
import { concatBytes, fromBase64, toBase64, toHex, utf8 } from './bytes';

export const KEY_LEN = 32;
const NONCE_LEN = 24;

// Kept per device so the cost can be raised later without breaking old spaces.
export const DEFAULT_KDF = { N: 2 ** 14, r: 8, p: 1 } as const;
export type KdfParams = { N: number; r: number; p: number };

export function randomBytes(len: number): Uint8Array {
  return ExpoCrypto.getRandomBytes(len);
}

export const newKey = () => randomBytes(KEY_LEN);

export type CodeKeys = { tag: string; wrapKey: Uint8Array };

/**
 * A short code is never used as a key on its own: it is stretched with scrypt
 * and salted with the device secret, so guessing needs this device's keystore
 * and one scrypt run per guess.
 */
export function deriveCodeKeys(code: string, deviceSecret: Uint8Array, kdf: KdfParams = DEFAULT_KDF): CodeKeys {
  const master = scrypt(utf8.encode(code), deviceSecret, { ...kdf, dkLen: KEY_LEN });
  const tag = toHex(hmac(sha256, master, utf8.encode('plus-equals/tag/v1')));
  const wrapKey = hmac(sha256, master, utf8.encode('plus-equals/wrap/v1'));
  master.fill(0);
  return { tag, wrapKey };
}

/** XChaCha20-Poly1305. Output is nonce || ciphertext || tag. */
export function sealBytes(key: Uint8Array, plaintext: Uint8Array, aad: string): Uint8Array {
  const nonce = randomBytes(NONCE_LEN);
  const box = xchacha20poly1305(key, nonce, utf8.encode(aad)).encrypt(plaintext);
  return concatBytes(nonce, box);
}

/** Throws when the key is wrong or the data or aad were changed. */
export function openBytes(key: Uint8Array, sealed: Uint8Array, aad: string): Uint8Array {
  const nonce = sealed.subarray(0, NONCE_LEN);
  return xchacha20poly1305(key, nonce, utf8.encode(aad)).decrypt(sealed.subarray(NONCE_LEN));
}

export function seal(key: Uint8Array, value: unknown, aad: string): string {
  return toBase64(sealBytes(key, utf8.encode(JSON.stringify(value)), aad));
}

export function open<T>(key: Uint8Array, sealed: string, aad: string): T {
  return JSON.parse(utf8.decode(openBytes(key, fromBase64(sealed), aad))) as T;
}

export function sha256Hex(data: Uint8Array | string): string {
  return toHex(sha256(typeof data === 'string' ? utf8.encode(data) : data));
}
