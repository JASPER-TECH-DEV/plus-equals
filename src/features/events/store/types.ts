import type { EventRecord } from '../types';

export interface EventStore {
  /** Server-ordered events first, then pending ones in the order they were made. */
  list(spaceId: string): Promise<EventRecord[]>;
  /** Inserts or replaces by clientId. */
  put(records: EventRecord[]): Promise<void>;
  pending(spaceId: string): Promise<EventRecord[]>;
  maxSeq(spaceId: string): Promise<number>;
  clear(spaceId: string): Promise<void>;
}

export function sortRecords(records: EventRecord[]): EventRecord[] {
  return records.sort((a, b) => {
    if (a.seq !== null && b.seq !== null) return a.seq - b.seq;
    if (a.seq !== null) return -1;
    if (b.seq !== null) return 1;
    return a.createdAt - b.createdAt;
  });
}
