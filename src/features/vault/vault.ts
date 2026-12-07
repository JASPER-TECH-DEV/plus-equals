import * as ExpoCrypto from 'expo-crypto';
import { fromBase64, toBase64, toHex } from '@/shared/bytes';
import { DEFAULT_KDF, deriveCodeKeys, KdfParams, newKey, open, openBytes, randomBytes, seal, sealBytes } from '@/shared/crypto';
import { store } from '@/shared/storage/store';
import type { Keyring, Note, SpaceMeta, Unlocked } from './types';

type SpaceRecord = {
  id: string;
  tag: string;
  /** Local key, sealed with the code's wrap key. */
  wrapped: string;
  /** Keyring and meta, sealed with the local key. */
  keyring: string;
  meta: string;
};

type StoredKeyring = { epoch: number; keys: Record<string, string> };

const K = {
  secret: 'pe_device_secret_v2',
  kdf: 'pe:v2:kdf',
  spaces: 'pe:v2:spaces',
  notes: (spaceId: string) => `pe:v2:notes:${spaceId}`,
};

const aad = {
  wrap: (id: string) => `space-local:${id}`,
  keyring: (id: string) => `space-keyring:${id}`,
  meta: (id: string) => `space-meta:${id}`,
  note: (spaceId: string, noteId: string) => `note:${spaceId}:${noteId}`,
};

type Device = { secret: Uint8Array; kdf: KdfParams };
let device: Promise<Device> | null = null;

export function getDevice(): Promise<Device> {
  device ??= (async () => {
    let hex = await store.getSecret(K.secret);
    if (!hex) {
      hex = toHex(randomBytes(32));
      await store.setSecret(K.secret, hex);
    }
    const saved = await store.getItem(K.kdf);
    const kdf: KdfParams = saved ? JSON.parse(saved) : DEFAULT_KDF;
    if (!saved) await store.setItem(K.kdf, JSON.stringify(kdf));
    return { secret: hexToBytes(hex), kdf };
  })();
  return device;
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

let queue: Promise<unknown> = Promise.resolve();

/** Runs read-modify-write cycles one at a time so concurrent saves never lose data. */
function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await store.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const writeJson = (key: string, value: unknown) => store.setItem(key, JSON.stringify(value));
const readSpaces = () => readJson<SpaceRecord[]>(K.spaces, []);

async function keysFor(code: string) {
  const d = await getDevice();
  return deriveCodeKeys(code, d.secret, d.kdf);
}

function encodeKeyring(ring: Keyring): StoredKeyring {
  const keys: Record<string, string> = {};
  for (const [epoch, key] of Object.entries(ring.keys)) keys[epoch] = toBase64(key);
  return { epoch: ring.epoch, keys };
}

function decodeKeyring(stored: StoredKeyring): Keyring {
  const keys: Record<number, Uint8Array> = {};
  for (const [epoch, key] of Object.entries(stored.keys)) keys[Number(epoch)] = fromBase64(key);
  return { epoch: stored.epoch, keys };
}

/** Returns the space this code opens, or null. Never says why. */
export async function unlock(code: string): Promise<Unlocked | null> {
  const { tag, wrapKey } = await keysFor(code);
  try {
    const rec = (await readSpaces()).find((s) => s.tag === tag);
    if (!rec) return null;
    const localKey = openBytes(wrapKey, fromBase64(rec.wrapped), aad.wrap(rec.id));
    const keyring = decodeKeyring(open<StoredKeyring>(localKey, rec.keyring, aad.keyring(rec.id)));
    const meta = open<SpaceMeta>(localKey, rec.meta, aad.meta(rec.id));
    return { id: rec.id, localKey, keyring, meta };
  } catch {
    return null;
  } finally {
    wrapKey.fill(0);
  }
}

type NewSpace = {
  name: string;
  accent: string;
  /** Set when joining a partner's space; otherwise a fresh space is made. */
  join?: { id: string; keyring: Keyring };
};

export function createSpace(code: string, input: NewSpace): Promise<Unlocked> {
  return serial(async () => {
    const { tag, wrapKey } = await keysFor(code);
    try {
      const spaces = await readSpaces();
      if (spaces.some((s) => s.tag === tag)) throw new Error('code-taken');
      const id = input.join?.id ?? ExpoCrypto.randomUUID();
      if (spaces.some((s) => s.id === id)) throw new Error('already-joined');
      const localKey = newKey();
      const keyring = input.join?.keyring ?? { epoch: 0, keys: { 0: newKey() } };
      const meta: SpaceMeta = { name: input.name, accent: input.accent, createdAt: Date.now() };
      spaces.push({
        id,
        tag,
        wrapped: toBase64(sealBytes(wrapKey, localKey, aad.wrap(id))),
        keyring: seal(localKey, encodeKeyring(keyring), aad.keyring(id)),
        meta: seal(localKey, meta, aad.meta(id)),
      });
      await writeJson(K.spaces, spaces);
      return { id, localKey, keyring, meta };
    } finally {
      wrapKey.fill(0);
    }
  });
}

/** Re-wraps the local key under a new code. Content is untouched. */
export function changeCode(space: Unlocked, newCode: string): Promise<'ok' | 'taken'> {
  return serial(async () => {
    const { tag, wrapKey } = await keysFor(newCode);
    try {
      const spaces = await readSpaces();
      if (spaces.some((s) => s.tag === tag)) return 'taken';
      const rec = spaces.find((s) => s.id === space.id);
      if (!rec) throw new Error('missing-space');
      rec.tag = tag;
      rec.wrapped = toBase64(sealBytes(wrapKey, space.localKey, aad.wrap(space.id)));
      await writeJson(K.spaces, spaces);
      return 'ok';
    } finally {
      wrapKey.fill(0);
    }
  });
}

function updateRecord(space: Unlocked, patch: (rec: SpaceRecord) => void): Promise<void> {
  return serial(async () => {
    const spaces = await readSpaces();
    const rec = spaces.find((s) => s.id === space.id);
    if (!rec) throw new Error('missing-space');
    patch(rec);
    await writeJson(K.spaces, spaces);
  });
}

export function saveMeta(space: Unlocked, meta: SpaceMeta): Promise<void> {
  return updateRecord(space, (rec) => {
    rec.meta = seal(space.localKey, meta, aad.meta(space.id));
  });
}

export function saveKeyring(space: Unlocked, keyring: Keyring): Promise<void> {
  return updateRecord(space, (rec) => {
    rec.keyring = seal(space.localKey, encodeKeyring(keyring), aad.keyring(space.id));
  });
}

export function deleteSpace(id: string): Promise<void> {
  return serial(async () => {
    await writeJson(K.spaces, (await readSpaces()).filter((s) => s.id !== id));
    await store.removeItem(K.notes(id));
  });
}

type NoteRecord = { id: string; box: string };

export async function listNotes(space: Unlocked): Promise<Note[]> {
  const recs = await readJson<NoteRecord[]>(K.notes(space.id), []);
  const notes: Note[] = [];
  for (const r of recs) {
    try {
      notes.push(open<Note>(space.localKey, r.box, aad.note(space.id, r.id)));
    } catch {
      // A corrupted or tampered note is skipped instead of breaking the list.
    }
  }
  return notes.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveNote(space: Unlocked, note: Note): Promise<void> {
  return serial(async () => {
    const recs = await readJson<NoteRecord[]>(K.notes(space.id), []);
    const box = seal(space.localKey, note, aad.note(space.id, note.id));
    const i = recs.findIndex((r) => r.id === note.id);
    if (i >= 0) recs[i] = { id: note.id, box };
    else recs.push({ id: note.id, box });
    await writeJson(K.notes(space.id), recs);
  });
}

export function deleteNote(space: Unlocked, noteId: string): Promise<void> {
  return serial(async () => {
    const recs = await readJson<NoteRecord[]>(K.notes(space.id), []);
    await writeJson(K.notes(space.id), recs.filter((r) => r.id !== noteId));
  });
}

export const newId = () => ExpoCrypto.randomUUID();
