import type { EventRecord } from '../types';
import { EventStore, sortRecords } from './types';

const DB_NAME = 'plus-equals';
const STORE = 'events';

let dbPromise: Promise<IDBDatabase> | null = null;

function database(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore(STORE, { keyPath: 'clientId' });
      store.createIndex('spaceId', 'spaceId');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function bySpace(spaceId: string): Promise<EventRecord[]> {
  const db = await database();
  const index = db.transaction(STORE).objectStore(STORE).index('spaceId');
  return request(index.getAll(IDBKeyRange.only(spaceId)) as IDBRequest<EventRecord[]>);
}

export const eventStore: EventStore = {
  async list(spaceId) {
    return sortRecords(await bySpace(spaceId));
  },

  async put(records) {
    if (!records.length) return;
    const db = await database();
    const tx = db.transaction(STORE, 'readwrite');
    for (const r of records) tx.objectStore(STORE).put(r);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async pending(spaceId) {
    return sortRecords((await bySpace(spaceId)).filter((r) => r.seq === null));
  },

  async maxSeq(spaceId) {
    return (await bySpace(spaceId)).reduce((max, r) => Math.max(max, r.seq ?? 0), 0);
  },

  async clear(spaceId) {
    const db = await database();
    const tx = db.transaction(STORE, 'readwrite');
    const index = tx.objectStore(STORE).index('spaceId');
    const keys = await request(index.getAllKeys(IDBKeyRange.only(spaceId)));
    for (const key of keys) tx.objectStore(STORE).delete(key);
  },
};
