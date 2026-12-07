// Runs the real app against PGlite, an in-process Postgres, so tests need no
// database server.
import { PGlite } from '@electric-sql/pglite';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp, type Deps } from '../src/app.ts';
import { Blobs } from '../src/blobs.ts';
import type { Db, Queryable } from '../src/db.ts';
import { migrate } from '../src/migrate.ts';
import type { PushSender, Target } from '../src/push.ts';

const INT8 = 20;

function pglite(): Db {
  const pg = new PGlite({ parsers: { [INT8]: (v: string) => Number(v) } });
  // Like pg, a query without parameters may hold several statements (migrations).
  const wrap = (q: Pick<PGlite, 'query' | 'exec'>): Queryable => ({
    query: async (sql, params) =>
      (params?.length ? (await q.query(sql, params)).rows : ((await q.exec(sql)).at(-1)?.rows ?? [])) as never[],
  });
  return {
    ...wrap(pg),
    tx: (fn) => pg.transaction((tx) => fn(wrap(tx))),
    close: () => pg.close(),
  };
}

export class FakeSender implements PushSender {
  sent: Target[][] = [];
  dead = new Set<string>();
  async send(targets: Target[]) {
    this.sent.push(targets);
    return targets.filter((t) => this.dead.has(t.endpoint)).map((t) => t.endpoint);
  }
}

export const JWT_SECRET = 'test-secret-that-is-long-enough-for-hs256';

export const ADMIN_TOKEN = 'admin-token-that-is-long-enough-for-tests';

type SetupOptions = Partial<Pick<Deps, 'rateLimit'>> & { readOnly?: boolean; minFreeBytes?: number; downloadLog?: string };

export async function setup(options: SetupOptions = {}) {
  const db = pglite();
  await migrate(db, () => undefined);
  const blobDir = await mkdtemp(join(tmpdir(), 'pe-blobs-'));
  const sender = new FakeSender();
  const { app, sessions } = await buildApp({
    db,
    blobs: new Blobs(blobDir, options.minFreeBytes ?? 0),
    sender,
    config: {
      jwtSecret: JWT_SECRET,
      trustProxy: false,
      allowedOrigins: ['https://calc.example'],
      readOnly: options.readOnly ?? false,
      movedTo: null,
      adminToken: ADMIN_TOKEN,
      downloadLog: options.downloadLog ?? null,
    },
    rateLimit: options.rateLimit,
  });
  await app.ready();

  const close = async () => {
    await app.close();
    await db.close();
    await rm(blobDir, { recursive: true, force: true });
  };

  return { app, db, sessions, sender, close };
}

type App = Awaited<ReturnType<typeof setup>>['app'];

export type User = Awaited<ReturnType<typeof signUp>>;

/** A device: creates an account, signs in, and calls the API as that account. */
export async function signUp(app: App) {
  const created = await app.inject({ method: 'POST', url: '/v1/accounts' });
  const { id, secret } = created.json() as { id: string; secret: string };
  const session = await app.inject({ method: 'POST', url: '/v1/session', payload: { id, secret } });
  const { token } = session.json() as { token: string };

  const call = async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: unknown) => {
    const res = await app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${token}` },
      ...(Buffer.isBuffer(payload)
        ? { payload, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/octet-stream' } }
        : payload !== undefined
          ? { payload: payload as object }
          : {}),
    });
    return { status: res.statusCode, body: String(res.headers['content-type']).includes('json') ? res.json() : undefined, raw: res.rawPayload };
  };

  return { id, secret, token, call };
}

export const inviteToken = () => randomBytes(24).toString('base64url');
export const sha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');
