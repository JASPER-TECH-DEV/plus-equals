export interface BlobCache {
  get(path: string): Promise<Uint8Array | null>;
  put(path: string, sealed: Uint8Array): Promise<void>;
  remove(path: string): Promise<void>;
  clear(spaceId: string): Promise<void>;
}
