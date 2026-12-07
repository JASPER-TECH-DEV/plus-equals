import type { MediaRef } from '@/features/events/types';
import { api } from '@/features/sync/api';
import { backendConfigured } from '@/features/sync/client';
import { newId } from '@/features/vault/vault';
import { fromBase64, toBase64 } from '@/shared/bytes';
import { newKey, openBytes, sealBytes } from '@/shared/crypto';
import { store } from '@/shared/storage/store';
import { blobCache } from './blobCache';

/** The bucket allows 30 MB; this leaves room for the nonce and tag. */
export const MAX_MEDIA_BYTES = 25 * 1024 * 1024;

export class MediaTooLargeError extends Error {
  constructor() {
    super('media-too-large');
  }
}

const aad = (path: string) => `blob:${path}`;
const pendingKey = (spaceId: string) => `media:pending:${spaceId}`;

async function readPending(spaceId: string): Promise<string[]> {
  return JSON.parse((await store.getItem(pendingKey(spaceId))) ?? '[]');
}

async function writePending(spaceId: string, paths: string[]) {
  if (paths.length) await store.setItem(pendingKey(spaceId), JSON.stringify(paths));
  else await store.removeItem(pendingKey(spaceId));
}

export type MediaInfo = Omit<MediaRef, 'path' | 'key' | 'size'>;

/**
 * Encrypts a file with its own key and keeps the sealed copy on this device.
 * The upload happens with the next sync, before the event that points to it.
 */
export async function storeMedia(spaceId: string, bytes: Uint8Array, info: MediaInfo): Promise<MediaRef> {
  if (bytes.length > MAX_MEDIA_BYTES) throw new MediaTooLargeError();
  const key = newKey();
  const path = `${spaceId}/${newId()}`;
  await blobCache.put(path, sealBytes(key, bytes, aad(path)));
  if (backendConfigured) await writePending(spaceId, [...(await readPending(spaceId)), path]);
  return { ...info, path, key: toBase64(key), size: bytes.length };
}

const isDuplicate = (error: { message?: string; statusCode?: string }) =>
  error.statusCode === '409' || /exists/i.test(error.message ?? '');

export async function uploadPending(spaceId: string) {
  const paths = await readPending(spaceId);
  if (!paths.length) return;
  const left = [...paths];
  for (const path of paths) {
    const sealed = await blobCache.get(path);
    if (sealed) {
      const { error } = await api.storage().upload(path, sealed.slice().buffer, { contentType: 'application/octet-stream' });
      if (error && !isDuplicate(error as { message?: string; statusCode?: string })) throw error;
    }
    left.splice(left.indexOf(path), 1);
    await writePending(spaceId, left);
  }
}

async function download(path: string): Promise<Uint8Array> {
  const { data, error } = await api.storage().createSignedUrl(path, 60);
  if (error || !data) throw error ?? new Error('media-unavailable');
  const res = await fetch(data.signedUrl);
  if (!res.ok) throw new Error('media-unavailable');
  return new Uint8Array(await res.arrayBuffer());
}

const inflight = new Map<string, Promise<Uint8Array>>();

/** Returns the plain bytes, fetching and caching the sealed copy when needed. */
export function loadMedia(ref: MediaRef): Promise<Uint8Array> {
  let job = inflight.get(ref.path);
  if (!job) {
    job = (async () => {
      let sealed = await blobCache.get(ref.path);
      if (!sealed) {
        sealed = await download(ref.path);
        await blobCache.put(ref.path, sealed);
      }
      return openBytes(fromBase64(ref.key), sealed, aad(ref.path));
    })().finally(() => inflight.delete(ref.path));
    inflight.set(ref.path, job);
  }
  return job;
}

export async function removeMedia(spaceId: string, ref: MediaRef) {
  await blobCache.remove(ref.path);
  const pending = await readPending(spaceId);
  if (pending.includes(ref.path)) await writePending(spaceId, pending.filter((p) => p !== ref.path));
  else if (backendConfigured) await api.storage().remove([ref.path]).catch(() => undefined);
}

export async function clearMedia(spaceId: string) {
  await blobCache.clear(spaceId);
  await store.removeItem(pendingKey(spaceId));
}
