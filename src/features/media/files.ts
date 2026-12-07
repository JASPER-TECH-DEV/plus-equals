import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { Exposed } from './files.types';

export async function readUri(uri: string): Promise<Uint8Array> {
  return new File(uri).bytes();
}

/**
 * Players and the share sheet need a real file. The plain copy lives in the
 * cache folder only while it is in use and is deleted on release.
 */
export function expose(bytes: Uint8Array, name: string, _mime?: string): Exposed {
  const file = new File(Paths.cache, `${Date.now()}-${name.replace(/[^\w.-]/g, '_')}`);
  file.create({ overwrite: true });
  file.write(bytes);
  return {
    uri: file.uri,
    release: () => {
      if (file.exists) file.delete();
    },
  };
}

export async function saveOrShare(bytes: Uint8Array, name: string, mime: string) {
  const exposed = expose(bytes, name);
  try {
    await Sharing.shareAsync(exposed.uri, { mimeType: mime, dialogTitle: name });
  } finally {
    exposed.release();
  }
}
