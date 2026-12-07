// Encrypted files on disk, at <dir>/<space id>/<file id>. The bytes are sealed
// on the phone with a per-file key the server never sees.
import { link, mkdir, readdir, readFile, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { ApiError } from './spaces.ts';

export const MAX_BLOB_BYTES = 30 * 1024 * 1024;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const isUuid = (s: string) => UUID.test(s);

export class Blobs {
  private readonly dir: string;
  private readonly minFreeBytes: number;

  constructor(dir: string, minFreeBytes = 512 * 1024 * 1024) {
    this.dir = dir;
    this.minFreeBytes = minFreeBytes;
  }

  private path(spaceId: string, id: string): string {
    if (!isUuid(spaceId) || !isUuid(id)) throw new ApiError(400, '22023', 'bad path');
    return join(this.dir, spaceId, id);
  }

  /** Stores a new file. Files are never overwritten. */
  async put(spaceId: string, id: string, bytes: Buffer): Promise<void> {
    const target = this.path(spaceId, id);
    if (bytes.length > MAX_BLOB_BYTES) throw new ApiError(413, '54000', 'file too large');
    await mkdir(join(this.dir, spaceId), { recursive: true });
    // Keep a safety margin so uploads can never fill the disk other sites share.
    const fs = await statfs(this.dir);
    if (fs.bavail * fs.bsize - bytes.length < this.minFreeBytes) throw new ApiError(507, '53100', 'storage full');
    const tmp = `${target}.${randomUUID()}.tmp`;
    await writeFile(tmp, bytes);
    try {
      // link() fails if the name is taken, so a complete file appears atomically or not at all.
      await link(tmp, target);
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') throw new ApiError(409, '409', 'the file already exists');
      throw e;
    } finally {
      await rm(tmp, { force: true });
    }
  }

  async get(spaceId: string, id: string): Promise<Buffer | null> {
    try {
      return await readFile(this.path(spaceId, id));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  async remove(spaceId: string, id: string): Promise<void> {
    await rm(this.path(spaceId, id), { force: true });
  }

  async list(spaceId: string): Promise<string[]> {
    if (!isUuid(spaceId)) return [];
    try {
      return (await readdir(join(this.dir, spaceId))).filter(isUuid);
    } catch {
      return [];
    }
  }

  /** How many files are stored and their total size, for the admin page. */
  async usage(): Promise<{ files: number; bytes: number }> {
    let files = 0;
    let bytes = 0;
    for (const space of (await readdir(this.dir).catch(() => [] as string[])).filter(isUuid)) {
      for (const name of (await readdir(join(this.dir, space)).catch(() => [] as string[])).filter(isUuid)) {
        const info = await stat(join(this.dir, space, name)).catch(() => null);
        if (!info) continue;
        files += 1;
        bytes += info.size;
      }
    }
    return { files, bytes };
  }

  async removeSpace(spaceId: string): Promise<void> {
    if (isUuid(spaceId)) await rm(join(this.dir, spaceId), { recursive: true, force: true });
  }
}
