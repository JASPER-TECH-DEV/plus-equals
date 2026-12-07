import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import websocket from '@fastify/websocket';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { checkSecret, createAccount, Sessions } from './accounts.ts';
import { adminRoutes } from './admin.ts';
import { Blobs, isUuid, MAX_BLOB_BYTES } from './blobs.ts';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { LiveHub } from './live.ts';
import { notifyPartner, type PushSender, registerPush, unregisterPush } from './push.ts';
import * as spaces from './spaces.ts';
import { ApiError, type EventRow, isMember, notMember } from './spaces.ts';

declare module 'fastify' {
  interface FastifyRequest {
    userId: string;
  }
}

export type Deps = {
  db: Db;
  config: Pick<Config, 'jwtSecret' | 'trustProxy' | 'allowedOrigins' | 'readOnly' | 'movedTo' | 'adminToken' | 'downloadLog'>;
  blobs: Blobs;
  sender: PushSender;
  logger?: boolean;
  /** Requests per minute for the general limit. Tests lower it. */
  rateLimit?: number;
};

const uuid = { type: 'string', pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' } as const;
const spaceParams = { type: 'object', required: ['space'], properties: { space: uuid } } as const;
const blobParams = { type: 'object', required: ['space', 'id'], properties: { space: uuid, id: uuid } } as const;
const perMinute = (max: number) => ({ rateLimit: { max, timeWindow: '1 minute' } });

const toEvent = (r: EventRow) => ({
  seq: r.seq,
  spaceId: r.space_id,
  clientId: r.client_id,
  author: r.author,
  body: r.body,
  quiet: r.quiet,
  createdAt: r.created_at.toISOString(),
});

export async function buildApp(deps: Deps) {
  const { db, blobs, sender, config } = deps;
  const sessions = new Sessions(config.jwtSecret);
  const hub = new LiveHub(db, sessions);

  const app = Fastify({
    logger: deps.logger ?? false,
    trustProxy: config.trustProxy,
    bodyLimit: 64 * 1024,
  });

  const bearerUser = (req: FastifyRequest): string | null => {
    const header = req.headers.authorization;
    return header?.startsWith('Bearer ') ? sessions.verify(header.slice(7)) : null;
  };

  // The phone app sends no Origin header; browsers only get through from the listed origins.
  await app.register(cors, {
    origin: config.allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 86400,
  });
  await app.register(rateLimit, {
    max: deps.rateLimit ?? 600,
    timeWindow: '1 minute',
    keyGenerator: (req) => bearerUser(req) ?? req.ip,
    errorResponseBuilder: (_req, ctx) => ({ statusCode: ctx.statusCode, code: '53400', message: 'too many requests' }),
  });
  await app.register(websocket, { options: { maxPayload: 4096 } });

  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: MAX_BLOB_BYTES }, (_req, body, done) =>
    done(null, body),
  );

  app.setErrorHandler((error: Error & { statusCode?: number; code?: string; validation?: unknown }, req, reply) => {
    if (error instanceof ApiError) return reply.status(error.status).send({ code: error.code, message: error.message });
    if (error.code === '23505') return reply.status(409).send({ code: '23505', message: 'already exists' });
    if (error.validation) return reply.status(400).send({ code: '22023', message: error.message });
    if (error.statusCode && error.statusCode < 500) {
      return reply.status(error.statusCode).send({ code: String(error.code ?? error.statusCode), message: error.message });
    }
    req.log.error(error);
    return reply.status(500).send({ code: 'XX000', message: 'server error' });
  });

  // While data is being copied elsewhere, nothing may change.
  app.addHook('onRequest', async (req, reply) => {
    if (!config.readOnly || req.method === 'GET' || req.url === '/v1/session') return;
    return reply.status(503).send({ code: 'read-only', message: 'moving to a new server' });
  });

  const auth = async (req: FastifyRequest, reply: FastifyReply) => {
    const userId = bearerUser(req);
    if (!userId) return reply.status(401).send({ code: '28000', message: 'not signed in' });
    req.userId = userId;
  };

  const memberOnly = async (req: FastifyRequest<{ Params: { space: string } }>) => {
    if (!(await isMember(db, req.params.space, req.userId))) throw notMember();
  };

  app.get('/up', async () => ({ ok: true }));

  app.get('/v1/config', async () =>
    config.movedTo
      ? { backend: 'supabase', url: config.movedTo.url, anonKey: config.movedTo.anonKey, readOnly: config.readOnly }
      : { backend: 'own', readOnly: config.readOnly },
  );

  // Browsers always send an Origin on this cross-site POST; the Android app never does.
  app.post('/v1/accounts', { config: { rateLimit: { max: 10, timeWindow: '1 hour' } } }, async (req) =>
    createAccount(db, req.headers.origin ? 'web' : 'android'),
  );

  app.post<{ Body: { id: string; secret: string } }>(
    '/v1/session',
    {
      config: perMinute(30),
      schema: {
        body: {
          type: 'object',
          required: ['id', 'secret'],
          additionalProperties: false,
          properties: { id: uuid, secret: { type: 'string', minLength: 16, maxLength: 128 } },
        },
      },
    },
    async (req, reply) => {
      if (!(await checkSecret(db, req.body.id, req.body.secret))) {
        return reply.status(401).send({ code: '28000', message: 'unknown account' });
      }
      const { token, expiresAt } = sessions.sign(req.body.id);
      return { token, expiresAt: new Date(expiresAt).toISOString(), userId: req.body.id };
    },
  );

  // Everything below needs a session.
  await app.register(async (api) => {
    api.addHook('preHandler', auth);

    api.post<{ Params: { space: string } }>('/v1/spaces/:space', { schema: { params: spaceParams } }, async (req) => {
      await spaces.createSpace(db, req.userId, req.params.space);
      return {};
    });

    api.get<{ Params: { space: string } }>('/v1/spaces/:space/members', { schema: { params: spaceParams } }, async (req) =>
      (await spaces.members(db, req.userId, req.params.space)).map((m) => ({
        userId: m.user_id,
        readSeq: m.read_seq,
        joinedAt: m.joined_at.toISOString(),
      })),
    );

    api.post<{ Params: { space: string }; Body: { tokenHash: string; ttlSeconds?: number } }>(
      '/v1/spaces/:space/invites',
      {
        config: perMinute(20),
        schema: {
          params: spaceParams,
          body: {
            type: 'object',
            required: ['tokenHash'],
            properties: { tokenHash: { type: 'string', maxLength: 64 }, ttlSeconds: { type: 'integer' } },
          },
        },
      },
      async (req) => {
        const expires = await spaces.createInvite(db, req.userId, req.params.space, req.body.tokenHash, req.body.ttlSeconds);
        return { expiresAt: expires.toISOString() };
      },
    );

    api.post<{ Params: { space: string }; Body: { token: string } }>(
      '/v1/spaces/:space/join',
      {
        config: perMinute(20),
        schema: {
          params: spaceParams,
          body: { type: 'object', required: ['token'], properties: { token: { type: 'string', minLength: 1, maxLength: 256 } } },
        },
      },
      async (req) => {
        await spaces.joinSpace(db, req.userId, req.params.space, req.body.token);
        hub.membersChanged(req.params.space).catch(() => undefined);
        return {};
      },
    );

    api.post<{ Params: { space: string }; Body: { seq: number } }>(
      '/v1/spaces/:space/read',
      {
        schema: {
          params: spaceParams,
          body: { type: 'object', required: ['seq'], properties: { seq: { type: 'integer', minimum: 0 } } },
        },
      },
      async (req) => {
        await spaces.markRead(db, req.userId, req.params.space, req.body.seq);
        return {};
      },
    );

    api.post<{ Params: { space: string } }>('/v1/spaces/:space/remove-partner', { schema: { params: spaceParams } }, async (req) => {
      await spaces.removePartner(db, req.userId, req.params.space);
      hub.membersChanged(req.params.space).catch(() => undefined);
      return {};
    });

    api.post<{ Params: { space: string } }>('/v1/spaces/:space/leave', { schema: { params: spaceParams } }, async (req) => {
      const deleted = await spaces.leaveSpace(db, req.userId, req.params.space);
      if (deleted) await blobs.removeSpace(req.params.space);
      else hub.membersChanged(req.params.space).catch(() => undefined);
      return { deleted };
    });

    api.post<{ Params: { space: string } }>(
      '/v1/spaces/:space/notify',
      { config: perMinute(30), schema: { params: spaceParams } },
      async (req) => ({ sent: await notifyPartner(db, sender, req.userId, req.params.space) }),
    );

    api.get<{ Params: { space: string }; Querystring: { after?: number; limit?: number } }>(
      '/v1/spaces/:space/events',
      {
        schema: {
          params: spaceParams,
          querystring: {
            type: 'object',
            properties: { after: { type: 'integer', minimum: 0 }, limit: { type: 'integer', minimum: 1, maximum: 500 } },
          },
        },
      },
      async (req) => (await spaces.pullEvents(db, req.userId, req.params.space, req.query.after ?? 0, req.query.limit)).map(toEvent),
    );

    api.post<{ Body: { events: spaces.NewEvent[] } }>(
      '/v1/events',
      {
        bodyLimit: 8 * 1024 * 1024,
        config: perMinute(120),
        schema: {
          body: {
            type: 'object',
            required: ['events'],
            properties: {
              events: {
                type: 'array',
                maxItems: 100,
                items: {
                  type: 'object',
                  required: ['spaceId', 'clientId', 'body'],
                  additionalProperties: false,
                  properties: {
                    spaceId: uuid,
                    clientId: uuid,
                    body: { type: 'string', minLength: 1, maxLength: 65536 },
                    quiet: { type: 'boolean', default: false },
                  },
                },
              },
            },
          },
        },
      },
      async (req) => {
        const rows = await spaces.pushEvents(db, req.userId, req.body.events);
        for (const spaceId of new Set(rows.map((r) => r.space_id))) hub.eventsAdded(spaceId).catch(() => undefined);
        return rows.map(toEvent);
      },
    );

    api.get('/v1/unread', async (req) => ({ total: await spaces.unreadTotal(db, req.userId) }));

    api.post<{ Body: { kind: string; endpoint: string; keys?: Record<string, string> } }>(
      '/v1/push',
      {
        config: perMinute(10),
        schema: {
          body: {
            type: 'object',
            required: ['kind', 'endpoint'],
            properties: {
              kind: { type: 'string', enum: ['web', 'expo'] },
              endpoint: { type: 'string', minLength: 1, maxLength: 2048 },
              keys: { type: ['object', 'null'] },
            },
          },
        },
      },
      async (req) => {
        await registerPush(db, req.userId, req.body.kind, req.body.endpoint, req.body.keys);
        return {};
      },
    );

    api.delete<{ Body: { endpoint: string } }>(
      '/v1/push',
      { schema: { body: { type: 'object', required: ['endpoint'], properties: { endpoint: { type: 'string', maxLength: 2048 } } } } },
      async (req) => {
        await unregisterPush(db, req.userId, req.body.endpoint);
        return {};
      },
    );

    api.get<{ Params: { space: string } }>(
      '/v1/blobs/:space',
      { schema: { params: spaceParams }, preHandler: memberOnly },
      async (req) => ({ names: await blobs.list(req.params.space) }),
    );

    api.put<{ Params: { space: string; id: string }; Body: Buffer }>(
      '/v1/blobs/:space/:id',
      { config: perMinute(60), schema: { params: blobParams }, preHandler: memberOnly },
      async (req, reply) => {
        if (!Buffer.isBuffer(req.body)) return reply.status(415).send({ code: '22023', message: 'send application/octet-stream' });
        await blobs.put(req.params.space, req.params.id, req.body);
        return reply.status(201).send({});
      },
    );

    api.get<{ Params: { space: string; id: string } }>(
      '/v1/blobs/:space/:id',
      { schema: { params: blobParams }, preHandler: memberOnly },
      async (req, reply) => {
        const bytes = await blobs.get(req.params.space, req.params.id);
        if (!bytes) return reply.status(404).send({ code: '404', message: 'not found' });
        return reply.header('Content-Type', 'application/octet-stream').header('Cache-Control', 'private, no-store').send(bytes);
      },
    );

    api.delete<{ Params: { space: string; id: string } }>(
      '/v1/blobs/:space/:id',
      { schema: { params: blobParams }, preHandler: memberOnly },
      async (req) => {
        await blobs.remove(req.params.space, req.params.id);
        return {};
      },
    );
  });

  app.get('/v1/live', { websocket: true }, (socket) => hub.attach(socket));

  await app.register(adminRoutes, { db, blobs, token: config.adminToken, downloadLog: config.downloadLog });

  app.addHook('onClose', async () => hub.close());

  return { app, hub, sessions };
}

export { isUuid };
