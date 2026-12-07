import { useCallback, useState } from 'react';
import type { MediaRef } from '@/features/events/types';
import { useOpenSpace } from '@/features/vault/session';
import { formatBytes } from '@/shared/time';
import { MAX_MEDIA_BYTES, MediaInfo, MediaTooLargeError, storeMedia } from './media';
import type { Picked } from './pickers';

/** Encrypts picked media for the open space, reporting problems through `notify`. */
export function useMediaUpload(notify: (message: string) => void) {
  const space = useOpenSpace();
  const [busy, setBusy] = useState(false);

  const upload = useCallback(
    async (pick: () => Promise<Picked | null>, extra?: Partial<MediaInfo>): Promise<MediaRef | null> => {
      setBusy(true);
      try {
        const picked = await pick();
        if (!picked) return null;
        return await storeMedia(space.id, picked.bytes, { ...picked.info, ...extra });
      } catch (e) {
        notify(e instanceof MediaTooLargeError ? `Files up to ${formatBytes(MAX_MEDIA_BYTES)} only` : 'Could not add that file');
        return null;
      } finally {
        setBusy(false);
      }
    },
    [space.id, notify],
  );

  return { upload, busy };
}
