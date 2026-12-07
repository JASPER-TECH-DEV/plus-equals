import type { EventRecord } from '../types';
import { EventStore, sortRecords } from './types';

export function createMemoryStore(): EventStore {
  const rows = new Map<string, EventRecord>();
  const forSpace = (spaceId: string) => [...rows.values()].filter((r) => r.spaceId === spaceId);

  return {
    async list(spaceId) {
      return sortRecords(forSpace(spaceId).map((r) => ({ ...r })));
    },
    async put(records) {
      for (const r of records) rows.set(r.clientId, { ...r });
    },
    async pending(spaceId) {
      return sortRecords(forSpace(spaceId).filter((r) => r.seq === null));
    },
    async maxSeq(spaceId) {
      return forSpace(spaceId).reduce((max, r) => Math.max(max, r.seq ?? 0), 0);
    },
    async clear(spaceId) {
      for (const r of forSpace(spaceId)) rows.delete(r.clientId);
    },
  };
}
