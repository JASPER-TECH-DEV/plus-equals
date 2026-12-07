import { Directory, File, Paths } from 'expo-file-system';
import type { BlobCache } from './blobCache.types';

function root(): Directory {
  const dir = new Directory(Paths.document, 'blobs');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

const fileFor = (path: string) => new File(root(), path.replace('/', '_'));

/** Sealed blobs on disk. Nothing here is readable without the key from the event. */
export const blobCache: BlobCache = {
  async get(path) {
    const file = fileFor(path);
    return file.exists ? file.bytes() : null;
  },
  async put(path, sealed) {
    const file = fileFor(path);
    if (file.exists) file.delete();
    file.create();
    file.write(sealed);
  },
  async remove(path) {
    const file = fileFor(path);
    if (file.exists) file.delete();
  },
  async clear(spaceId) {
    for (const entry of root().list()) {
      if (entry.name.startsWith(spaceId)) entry.delete();
    }
  },
};
