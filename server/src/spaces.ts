// The rules Supabase enforced with row level security and SQL functions
// (supabase/migrations/20261207010000_spaces.sql), written as plain queries.
// Error codes match the Postgres ones the app already understands.
import { createHash } from 'node:crypto';
import type { Db, Queryable } from './db.ts';

export class ApiError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const notMember = () => new ApiError(403, '42501', 'not a member');
const spaceFull = () => new ApiError(409, 'P0001', 'space is full');
const inviteInvalid = () => new ApiError(400, 'P0002', 'invite not valid');

export type EventRow = {
  seq: number;
  space_id: string;
  client_id: string;
  author: string | null;
  body: string;
  quiet: boolean;
  created_at: Date;
};

export type NewEvent = { spaceId: string; clientId: string; body: string; quiet: boolean };

const MAX_PAGE = 500;
const EVENT_COLUMNS = 'seq, space_id, client_id, author, body, quiet, created_at';

export async function isMember(q: Queryable, spaceId: string, userId: string): Promise<boolean> {
  const rows = await q.query('select 1 from space_members where space_id = $1 and user_id = $2', [spaceId, userId]);
  return rows.length > 0;
}

async function memberCount(q: Queryable, spaceId: string): Promise<number> {
  const [row] = await q.query<{ n: number }>('select count(*)::int as n from space_members where space_id = $1', [spaceId]);
  return row.n;
}

export async function memberIds(q: Queryable, spaceId: string): Promise<string[]> {
  const rows = await q.query<{ user_id: string }>('select user_id from space_members where space_id = $1', [spaceId]);
  return rows.map((r) => r.user_id);
}

export function createSpace(db: Db, me: string, spaceId: string): Promise<void> {
  return db.tx(async (q) => {
    const existing = await q.query('select 1 from spaces where id = $1 for update', [spaceId]);
    if (existing.length) {
      if (await isMember(q, spaceId, me)) return;
      throw new ApiError(409, '23505', 'space exists');
    }
    await q.query('insert into spaces (id) values ($1)', [spaceId]);
    await q.query('insert into space_members (space_id, user_id) values ($1, $2)', [spaceId, me]);
  });
}

export function createInvite(db: Db, me: string, spaceId: string, tokenHash: string, ttlSeconds = 600): Promise<Date> {
  return db.tx(async (q) => {
    if (!(await isMember(q, spaceId, me))) throw notMember();
    if ((await memberCount(q, spaceId)) >= 2) throw spaceFull();
    if (!/^[0-9a-f]{64}$/.test(tokenHash)) throw new ApiError(400, '22023', 'bad token');
    const ttl = Math.min(Math.max(Math.floor(ttlSeconds) || 600, 60), 3600);
    await q.query('delete from space_invites where space_id = $1 and used_at is null', [spaceId]);
    const [row] = await q.query<{ expires_at: Date }>(
      `insert into space_invites (token_hash, space_id, created_by, expires_at)
       values ($1, $2, $3, now() + make_interval(secs => $4)) returning expires_at`,
      [tokenHash, spaceId, me, ttl],
    );
    return row.expires_at;
  });
}

export function joinSpace(db: Db, me: string, spaceId: string, token: string): Promise<void> {
  return db.tx(async (q) => {
    if (await isMember(q, spaceId, me)) return;
    const hash = createHash('sha256').update(token, 'utf8').digest('hex');
    const [invite] = await q.query<{ used_at: Date | null; expires_at: Date }>(
      'select used_at, expires_at from space_invites where token_hash = $1 and space_id = $2 for update',
      [hash, spaceId],
    );
    if (!invite || invite.used_at || invite.expires_at.getTime() < Date.now()) throw inviteInvalid();
    await q.query('select 1 from spaces where id = $1 for update', [spaceId]);
    if ((await memberCount(q, spaceId)) >= 2) throw spaceFull();
    await q.query('insert into space_members (space_id, user_id) values ($1, $2)', [spaceId, me]);
    await q.query('update space_invites set used_at = now() where token_hash = $1', [hash]);
  });
}

export async function markRead(db: Db, me: string, spaceId: string, seq: number): Promise<void> {
  await db.query('update space_members set read_seq = greatest(read_seq, $3) where space_id = $1 and user_id = $2', [
    spaceId,
    me,
    seq,
  ]);
}

export function removePartner(db: Db, me: string, spaceId: string): Promise<void> {
  return db.tx(async (q) => {
    if (!(await isMember(q, spaceId, me))) throw notMember();
    await q.query('delete from space_members where space_id = $1 and user_id <> $2', [spaceId, me]);
    await q.query('delete from space_invites where space_id = $1', [spaceId]);
  });
}

/** Returns true when the caller was the last member and the space is gone. */
export function leaveSpace(db: Db, me: string, spaceId: string): Promise<boolean> {
  return db.tx(async (q) => {
    await q.query('delete from space_members where space_id = $1 and user_id = $2', [spaceId, me]);
    if ((await memberCount(q, spaceId)) > 0) return false;
    await q.query('delete from spaces where id = $1', [spaceId]);
    return true;
  });
}

export async function unreadTotal(db: Db, me: string): Promise<number> {
  const [row] = await db.query<{ n: number }>(
    `select count(*)::int as n
     from space_members m
     join events e on e.space_id = m.space_id and e.seq > m.read_seq
     where m.user_id = $1 and e.author is distinct from m.user_id and not e.quiet`,
    [me],
  );
  return row.n;
}

/** Members of a space, or nobody when the caller is not one of them. */
export async function members(db: Db, me: string, spaceId: string) {
  if (!(await isMember(db, spaceId, me))) return [];
  return db.query<{ user_id: string; read_seq: number; joined_at: Date }>(
    'select user_id, read_seq, joined_at from space_members where space_id = $1 order by joined_at',
    [spaceId],
  );
}

export async function pullEvents(db: Db, me: string, spaceId: string, afterSeq: number, limit = MAX_PAGE): Promise<EventRow[]> {
  if (!(await isMember(db, spaceId, me))) return [];
  return db.query<EventRow>(
    `select ${EVENT_COLUMNS} from events where space_id = $1 and seq > $2 order by seq limit $3`,
    [spaceId, afterSeq, Math.min(Math.max(limit, 1), MAX_PAGE)],
  );
}

/**
 * Inserts events written by the caller. Ones already stored (same client id)
 * are skipped, and only the new rows come back, as with an upsert that
 * ignores duplicates.
 */
export function pushEvents(db: Db, me: string, events: NewEvent[]): Promise<EventRow[]> {
  return db.tx(async (q) => {
    const checked = new Set<string>();
    const inserted: EventRow[] = [];
    for (const e of events) {
      if (!checked.has(e.spaceId)) {
        if (!(await isMember(q, e.spaceId, me))) throw notMember();
        checked.add(e.spaceId);
      }
      const rows = await q.query<EventRow>(
        `insert into events (space_id, client_id, author, body, quiet) values ($1, $2, $3, $4, $5)
         on conflict (client_id) do nothing returning ${EVENT_COLUMNS}`,
        [e.spaceId, e.clientId, me, e.body, e.quiet],
      );
      inserted.push(...rows);
    }
    return inserted;
  });
}
