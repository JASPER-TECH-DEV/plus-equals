// The admin page: usage numbers for whoever runs the server.
//
// /admin serves a small static page; the numbers come from /admin/stats and
// need the ADMIN_TOKEN as a bearer token. Without a token set, all of it is off.
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Blobs } from './blobs.ts';
import type { Db } from './db.ts';
import { collectStats } from './stats.ts';

type Options = { db: Db; blobs: Blobs; token: string | null; downloadLog: string | null };

const PAGE_DIR = fileURLToPath(new URL('../admin/', import.meta.url));
const FILES = {
  '/admin': ['index.html', 'text/html; charset=utf-8'],
  '/admin/admin.css': ['admin.css', 'text/css; charset=utf-8'],
  '/admin/admin.js': ['admin.js', 'text/javascript; charset=utf-8'],
} as const;

const digest = (s: string) => createHash('sha256').update(s, 'utf8').digest();

function secure(reply: FastifyReply) {
  return reply
    .header(
      'Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    )
    .header('Referrer-Policy', 'no-referrer')
    .header('X-Content-Type-Options', 'nosniff')
    .header('X-Robots-Tag', 'noindex, nofollow')
    .header('Cache-Control', 'no-store');
}

export async function adminRoutes(app: FastifyInstance, { db, blobs, token, downloadLog }: Options) {
  if (!token) return;
  const expected = digest(token);
  const limit = { rateLimit: { max: 20, timeWindow: '1 minute' } };

  for (const [url, [file, type]] of Object.entries(FILES)) {
    const body = await readFile(PAGE_DIR + file);
    app.get(url, { config: limit }, async (_req, reply) => secure(reply).type(type).send(body));
  }

  app.get('/admin/stats', { config: limit }, async (req: FastifyRequest, reply) => {
    const header = req.headers.authorization ?? '';
    // Hashing first makes both sides the same length, so the comparison takes the same time.
    if (!header.startsWith('Bearer ') || !timingSafeEqual(digest(header.slice(7)), expected)) {
      return secure(reply).status(401).send({ code: '28000', message: 'wrong admin key' });
    }
    return secure(reply).send(await collectStats(db, blobs, downloadLog));
  });
}
