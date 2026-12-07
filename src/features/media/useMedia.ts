import { useEffect, useState } from 'react';
import type { MediaRef } from '@/features/events/types';
import { toBase64 } from '@/shared/bytes';
import { expose } from './files';
import { loadMedia } from './media';

type MediaState = { uri?: string; failed: boolean };

const IMAGE_CACHE_SIZE = 40;
const imageCache = new Map<string, string>();

function remember(path: string, uri: string) {
  imageCache.delete(path);
  imageCache.set(path, uri);
  if (imageCache.size > IMAGE_CACHE_SIZE) imageCache.delete(imageCache.keys().next().value!);
}

/** Decrypts an image into a data URI. Kept in memory only. */
export function useImageUri(ref: MediaRef | undefined): MediaState {
  const cached = ref ? imageCache.get(ref.path) : undefined;
  const [state, setState] = useState<MediaState & { path?: string }>({ failed: false });

  useEffect(() => {
    if (!ref || imageCache.has(ref.path)) return;
    let live = true;
    loadMedia(ref)
      .then((bytes) => {
        const uri = `data:${ref.mime};base64,${toBase64(bytes)}`;
        remember(ref.path, uri);
        if (live) setState({ uri, failed: false, path: ref.path });
      })
      .catch(() => live && setState({ failed: true, path: ref.path }));
    return () => {
      live = false;
    };
  }, [ref]);

  if (cached) return { uri: cached, failed: false };
  return state.path === ref?.path ? state : { failed: false };
}

/**
 * Decrypts audio or a document to a temporary URI, only once `active` is set,
 * and removes the plain copy when the component goes away.
 */
export function useFileUri(ref: MediaRef | undefined, active: boolean): MediaState {
  const [state, setState] = useState<MediaState & { path?: string }>({ failed: false });

  useEffect(() => {
    if (!ref || !active) return;
    let live = true;
    let release: (() => void) | undefined;
    loadMedia(ref)
      .then((bytes) => {
        const exposed = expose(bytes, ref.name ?? 'media', ref.mime);
        if (!live) return exposed.release();
        release = exposed.release;
        setState({ uri: exposed.uri, failed: false, path: ref.path });
      })
      .catch(() => live && setState({ failed: true, path: ref.path }));
    return () => {
      live = false;
      release?.();
    };
  }, [ref, active]);

  return state.path === ref?.path ? state : { failed: false };
}
