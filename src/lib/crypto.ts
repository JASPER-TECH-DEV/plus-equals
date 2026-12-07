// Encryption for hidden spaces.
//
// Key design (see README "Security model"):
// - Every device has a 32-byte random DEVICE SECRET kept in the OS keystore.
// - A code never encrypts data directly (4 digits = only 10,000 guesses).
//   Instead: master = scrypt(code, deviceSecret). An attacker needs the
//   physical device's keystore AND has to pay scrypt per guess.
// - From master we derive a lookup TAG (finds the space for a code without
//   storing the code) and a WRAP KEY (encrypts the space's real key).
// - Every space has its own random 32-byte SPACE KEY. All content is sealed
//   with XChaCha20-Poly1305 under that key. In Phase 2 the space key is what
//   gets shared with the other person via QR; codes stay per-person.
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { bytesToHex, hexToBytes, utf8ToBytes } from '@noble/ciphers/utils.js';
import { hmac } from '@noble/hashes/hmac.js';
import { scrypt } from '@noble/hashes/scrypt.js';
import { sha256 } from '@noble/hashes/sha2.js';
import * as Crypto from 'expo-crypto';

// scrypt cost. 2^14 keeps unlock around a fraction of a second on phones
// while still costing an attacker real time per guess. Stored per device so it
// can be raised later without breaking existing spaces.
export const DEFAULT_KDF = { N: 2 ** 14, r: 8, p: 1 } as const;
export type KdfParams = { N: number; r: number; p: number };

export type Sealed = { n: string; c: string }; // hex nonce, hex ciphertext+tag

export async function randomBytes(len: number): Promise<Uint8Array> {
  return Crypto.getRandomBytesAsync(len);
}

export type CodeKeys = { tag: string; wrapKey: Uint8Array };

/** Slow step: run once per "=" press that looks like a code. */
export function deriveCodeKeys(code: string, deviceSecret: Uint8Array, kdf: KdfParams = DEFAULT_KDF): CodeKeys {
  const master = scrypt(utf8ToBytes(code), deviceSecret, { ...kdf, dkLen: 32 });
  const tag = bytesToHex(hmac(sha256, master, utf8ToBytes('calc-spaces/tag/v1')));
  const wrapKey = hmac(sha256, master, utf8ToBytes('calc-spaces/wrap/v1'));
  master.fill(0);
  return { tag, wrapKey };
}

export async function seal(key: Uint8Array, plaintext: Uint8Array, aad: string): Promise<Sealed> {
  const nonce = await randomBytes(24);
  const c = xchacha20poly1305(key, nonce, utf8ToBytes(aad)).encrypt(plaintext);
  return { n: bytesToHex(nonce), c: bytesToHex(c) };
}

/** Throws if the key is wrong or the data/aad was tampered with. */
export function open(key: Uint8Array, box: Sealed, aad: string): Uint8Array {
  return xchacha20poly1305(key, hexToBytes(box.n), utf8ToBytes(aad)).decrypt(hexToBytes(box.c));
}

export async function sealJson(key: Uint8Array, value: unknown, aad: string): Promise<Sealed> {
  return seal(key, utf8ToBytes(JSON.stringify(value)), aad);
}

export function openJson<T>(key: Uint8Array, box: Sealed, aad: string): T {
  return JSON.parse(utf8Decode(open(key, box, aad))) as T;
}

// Hermes may lack TextDecoder on some versions, so decode UTF-8 by hand.
export function utf8Decode(b: Uint8Array): string {
  if (typeof TextDecoder !== 'undefined') return new TextDecoder().decode(b);
  let out = '';
  for (let i = 0; i < b.length; ) {
    const x = b[i++];
    let cp: number;
    if (x < 0x80) cp = x;
    else if (x < 0xe0) cp = ((x & 0x1f) << 6) | (b[i++] & 0x3f);
    else if (x < 0xf0) cp = ((x & 0x0f) << 12) | ((b[i++] & 0x3f) << 6) | (b[i++] & 0x3f);
    else cp = ((x & 0x07) << 18) | ((b[i++] & 0x3f) << 12) | ((b[i++] & 0x3f) << 6) | (b[i++] & 0x3f);
    out += String.fromCodePoint(cp);
  }
  return out;
}

export { bytesToHex, hexToBytes };
