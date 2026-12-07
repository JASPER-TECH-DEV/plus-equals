// High-level vault: spaces and notes, always encrypted at rest.
// Nothing here stores a code, a space name or a note in readable form.
import * as Crypto from 'expo-crypto';
import {
  DEFAULT_KDF, KdfParams, Sealed, bytesToHex, deriveCodeKeys, hexToBytes, open, openJson,
  randomBytes, seal, sealJson,
} from './crypto';
import { store } from './store';

/**
 * A space is an equation: Me + {name} = {result}.
 * `name` is the other person (or thing); `result` is what the two make
 * together ("love", "business"). Spaces made before `result` existed read as "?".
 */
export type SpaceMeta = { name: string; result?: string; accent: string; createdAt: number };
export type NewSpace = Pick<SpaceMeta, 'name' | 'result' | 'accent'>;
export type Unlocked = { id: string; key: Uint8Array; meta: SpaceMeta };
export type Note = { id: string; title: string; body: string; updatedAt: number };

type SpaceRecord = { id: string; tag: string; wrapped: Sealed; meta: Sealed };
type NoteRecord = { id: string; box: Sealed };

const K = {
  secret: 'cs_device_secret_v1',
  kdf: 'cs:v1:kdf',
  spaces: 'cs:v1:spaces',
  notes: (spaceId: string) => `cs:v1:notes:${spaceId}`,
};
const aad = {
  wrap: (id: string) => `space-key:${id}`,
  meta: (id: string) => `space-meta:${id}`,
  note: (spaceId: string, noteId: string) => `note:${spaceId}:${noteId}`,
};

// --- device secret --------------------------------------------------------

type Device = { secret: Uint8Array; kdf: KdfParams };
let device: Promise<Device> | null = null;

export function getDevice(): Promise<Device> {
  device ??= (async () => {
    let hex = await store.getSecret(K.secret);
    if (!hex) {
      hex = bytesToHex(await randomBytes(32));
      await store.setSecret(K.secret, hex);
    }
    let kdf: KdfParams = DEFAULT_KDF;
    const saved = await store.getItem(K.kdf);
    if (saved) kdf = JSON.parse(saved);
    else await store.setItem(K.kdf, JSON.stringify(kdf));
    return { secret: hexToBytes(hex), kdf };
  })();
  return device;
}

// --- serialised read-modify-write ------------------------------------------

let queue: Promise<unknown> = Promise.resolve();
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
const writeJson = (key: string, v: unknown) => store.setItem(key, JSON.stringify(v));
const readSpaces = () => readJson<SpaceRecord[]>(K.spaces, []);

async function keysFor(code: string) {
  const d = await getDevice();
  return deriveCodeKeys(code, d.secret, d.kdf);
}

// --- spaces ----------------------------------------------------------------

/** Returns the space for this code, or null. Never says why it failed. */
export async function unlock(code: string): Promise<Unlocked | null> {
  const { tag, wrapKey } = await keysFor(code);
  const rec = (await readSpaces()).find((s) => s.tag === tag);
  if (!rec) return null;
  try {
    const key = open(wrapKey, rec.wrapped, aad.wrap(rec.id));
    const meta = openJson<SpaceMeta>(key, rec.meta, aad.meta(rec.id));
    return { id: rec.id, key, meta };
  } catch {
    return null;
  } finally {
    wrapKey.fill(0);
  }
}

export function createSpace(code: string, input: NewSpace): Promise<Unlocked> {
  return serial(async () => {
    const { tag, wrapKey } = await keysFor(code);
    const spaces = await readSpaces();
    if (spaces.some((s) => s.tag === tag)) throw new Error('code-taken');
    const id = Crypto.randomUUID();
    const key = await randomBytes(32);
    const meta: SpaceMeta = { ...input, createdAt: Date.now() };
    spaces.push({
      id,
      tag,
      wrapped: await seal(wrapKey, key, aad.wrap(id)),
      meta: await sealJson(key, meta, aad.meta(id)),
    });
    wrapKey.fill(0);
    await writeJson(K.spaces, spaces);
    return { id, key, meta };
  });
}

/** Re-wraps the space key under a new code. Content is untouched. */
export function changeCode(u: Unlocked, newCode: string): Promise<'ok' | 'taken'> {
  return serial(async () => {
    const { tag, wrapKey } = await keysFor(newCode);
    const spaces = await readSpaces();
    if (spaces.some((s) => s.tag === tag)) return 'taken';
    const rec = spaces.find((s) => s.id === u.id);
    if (!rec) throw new Error('missing-space');
    rec.tag = tag;
    rec.wrapped = await seal(wrapKey, u.key, aad.wrap(u.id));
    wrapKey.fill(0);
    await writeJson(K.spaces, spaces);
    return 'ok';
  });
}

export function updateMeta(u: Unlocked, meta: SpaceMeta): Promise<void> {
  return serial(async () => {
    const spaces = await readSpaces();
    const rec = spaces.find((s) => s.id === u.id);
    if (!rec) throw new Error('missing-space');
    rec.meta = await sealJson(u.key, meta, aad.meta(u.id));
    await writeJson(K.spaces, spaces);
  });
}

export function deleteSpace(id: string): Promise<void> {
  return serial(async () => {
    await writeJson(K.spaces, (await readSpaces()).filter((s) => s.id !== id));
    await store.removeItem(K.notes(id));
  });
}

// --- notes -----------------------------------------------------------------

export async function listNotes(u: Unlocked): Promise<Note[]> {
  const recs = await readJson<NoteRecord[]>(K.notes(u.id), []);
  const notes: Note[] = [];
  for (const r of recs) {
    try {
      notes.push(openJson<Note>(u.key, r.box, aad.note(u.id, r.id)));
    } catch {
      // Unreadable item (corrupt or tampered): skip it rather than fail the list.
    }
  }
  return notes.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveNote(u: Unlocked, note: Note): Promise<void> {
  return serial(async () => {
    const recs = await readJson<NoteRecord[]>(K.notes(u.id), []);
    const box = await sealJson(u.key, note, aad.note(u.id, note.id));
    const i = recs.findIndex((r) => r.id === note.id);
    if (i >= 0) recs[i] = { id: note.id, box };
    else recs.push({ id: note.id, box });
    await writeJson(K.notes(u.id), recs);
  });
}

export function deleteNote(u: Unlocked, noteId: string): Promise<void> {
  return serial(async () => {
    const recs = await readJson<NoteRecord[]>(K.notes(u.id), []);
    await writeJson(K.notes(u.id), recs.filter((r) => r.id !== noteId));
  });
}

export const newNoteId = () => Crypto.randomUUID();
