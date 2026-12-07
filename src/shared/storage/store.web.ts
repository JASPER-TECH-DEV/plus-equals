import { fromBase64, toBase64, utf8 } from '@/shared/bytes';

const memory = new Map<string, string>();

function local(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

const get = async (key: string) => local()?.getItem(key) ?? memory.get(key) ?? null;

const set = async (key: string, value: string) => {
  const ls = local();
  if (ls) ls.setItem(key, value);
  else memory.set(key, value);
};

const remove = async (key: string) => {
  local()?.removeItem(key);
  memory.delete(key);
};

/*
 * Browsers have no keystore, so secrets are sealed with an AES-GCM key that
 * WebCrypto marks non-extractable and that lives in IndexedDB. A copy of
 * localStorage on its own is useless, and page scripts can use the key but
 * never read it.
 */
const KEY_DB = 'plus-equals-keys';
const KEY_STORE = 'keys';
const KEY_ID = 'secrets';
const IV_LEN = 12;

let keyPromise: Promise<CryptoKey> | null = null;

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(KEY_DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(KEY_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function idb<T>(db: IDBDatabase, mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = op(db.transaction(KEY_STORE, mode).objectStore(KEY_STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function secretsKey(): Promise<CryptoKey> {
  keyPromise ??= (async () => {
    const db = await openKeyDb();
    const existing = await idb<CryptoKey | undefined>(db, 'readonly', (s) => s.get(KEY_ID));
    if (existing) return existing;
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    await idb(db, 'readwrite', (s) => s.put(key, KEY_ID));
    return key;
  })();
  return keyPromise;
}

async function sealSecret(value: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(IV_LEN));
  const box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await secretsKey(), utf8.encode(value).slice()));
  const out = new Uint8Array(IV_LEN + box.length);
  out.set(iv);
  out.set(box, IV_LEN);
  return `v1.${toBase64(out)}`;
}

async function openSecret(sealed: string): Promise<string | null> {
  const bytes = fromBase64(sealed.slice(3));
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, IV_LEN) }, await secretsKey(), bytes.slice(IV_LEN));
    return utf8.decode(new Uint8Array(plain));
  } catch {
    return null;
  }
}

const secretKey = (name: string) => `secret:${name}`;

async function getSecret(name: string): Promise<string | null> {
  const stored = await get(secretKey(name));
  if (!stored) return null;
  if (stored.startsWith('v1.')) return openSecret(stored);
  // Written before secrets were sealed: seal it now.
  await set(secretKey(name), await sealSecret(stored));
  return stored;
}

async function setSecret(name: string, value: string) {
  await set(secretKey(name), await sealSecret(value));
}

export const store = {
  getSecret,
  setSecret,
  getItem: get,
  setItem: set,
  removeItem: remove,
};
