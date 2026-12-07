// Anonymous device accounts. A phone gets a random id and secret once; the
// secret is stored as a bcrypt hash, the same format Supabase Auth uses, so
// accounts can move there with their ids unchanged.
import bcrypt from 'bcryptjs';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Queryable } from './db.ts';

const SESSION_SECONDS = 3600;
const BCRYPT_ROUNDS = 10;
// Compared against when the id is unknown, so both cases take the same time.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-secret', BCRYPT_ROUNDS);

const b64url = (buf: Buffer) => buf.toString('base64url');

export class Sessions {
  private readonly key: Buffer;

  constructor(secret: string) {
    this.key = Buffer.from(secret, 'utf8');
  }

  sign(userId: string, now = Date.now()): { token: string; expiresAt: number } {
    const exp = Math.floor(now / 1000) + SESSION_SECONDS;
    const head = b64url(Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
    const body = b64url(Buffer.from(JSON.stringify({ sub: userId, exp })));
    const sig = b64url(createHmac('sha256', this.key).update(`${head}.${body}`).digest());
    return { token: `${head}.${body}.${sig}`, expiresAt: exp * 1000 };
  }

  /** Returns the user id, or null for anything forged, malformed or expired. */
  verify(token: string, now = Date.now()): string | null {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [head, body, sig] = parts;
    const expected = createHmac('sha256', this.key).update(`${head}.${body}`).digest();
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    try {
      const header = JSON.parse(Buffer.from(head, 'base64url').toString());
      const claims = JSON.parse(Buffer.from(body, 'base64url').toString());
      if (header.alg !== 'HS256') return null;
      if (typeof claims.sub !== 'string' || typeof claims.exp !== 'number') return null;
      if (claims.exp * 1000 <= now) return null;
      return claims.sub;
    } catch {
      return null;
    }
  }
}

export type Platform = 'android' | 'web';

export async function createAccount(db: Queryable, platform: Platform): Promise<{ id: string; secret: string }> {
  const id = randomUUID();
  const secret = b64url(randomBytes(32));
  const hash = await bcrypt.hash(secret, BCRYPT_ROUNDS);
  await db.query('insert into accounts (id, secret_hash, platform) values ($1, $2, $3)', [id, hash, platform]);
  return { id, secret };
}

export async function checkSecret(db: Queryable, id: string, secret: string): Promise<boolean> {
  const rows = await db.query<{ secret_hash: string }>('select secret_hash from accounts where id = $1', [id]);
  const ok = await bcrypt.compare(secret, rows[0]?.secret_hash ?? DUMMY_HASH);
  return ok && rows.length === 1;
}
