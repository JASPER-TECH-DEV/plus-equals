import type { BlobCache } from './blobCache.types';

const DB_NAME = 'plus-equals-blobs';
const STORE = 'blobs';

let dbPromise: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await database();
  const req = op(db.transaction(STORE, mode).objectStore(STORE));
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export const blobCache: BlobCache = {
  async get(path) {
    const value = await run<Uint8Array | undefined>('readonly', (s) => s.get(path));
    return value ?? null;
  },
  async put(path, sealed) {
    await run('readwrite', (s) => s.put(sealed, path));
  },
  async remove(path) {
    await run('readwrite', (s) => s.delete(path));
  },
  async clear(spaceId) {
    await run('readwrite', (s) => s.delete(IDBKeyRange.bound(`${spaceId}/`, `${spaceId}/￿`)));
  },
};
