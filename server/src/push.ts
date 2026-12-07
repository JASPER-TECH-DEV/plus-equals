// "Something new" pings. The message never says what or where: it reads like
// a calculator's. Same behaviour as supabase/functions/notify.
import * as webpush from 'web-push';
import type { Config } from './config.ts';
import type { Db } from './db.ts';
import { ApiError, isMember, memberIds, notMember } from './spaces.ts';

const THROTTLE_MS = 30_000;
const MESSAGE = { title: 'Calculator', body: 'Calculation complete' };

export type Target = { endpoint: string; kind: 'web' | 'expo'; keys: { p256dh: string; auth: string } | null };

/** Delivers pings. Returns the endpoints that no longer exist. */
export interface PushSender {
  send(targets: Target[]): Promise<string[]>;
}

export function pushSender(vapid: Config['vapid']): PushSender {
  if (vapid) webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);

  async function sendWeb(target: Target): Promise<boolean> {
    if (!vapid || !target.keys) return true;
    try {
      await webpush.sendNotification(
        { endpoint: target.endpoint, keys: target.keys },
        JSON.stringify(MESSAGE),
        { TTL: 86_400, urgency: 'normal', topic: 'calc' },
      );
      return true;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      return status !== 404 && status !== 410;
    }
  }

  async function sendExpo(targets: Target[]): Promise<string[]> {
    if (!targets.length) return [];
    const res = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(targets.map((t) => ({ to: t.endpoint, ...MESSAGE, sound: 'default', channelId: 'calc', priority: 'high' }))),
    }).catch(() => null);
    if (!res?.ok) return [];
    const { data } = (await res.json()) as { data: { details?: { error?: string } }[] };
    return targets.filter((_, i) => data[i]?.details?.error === 'DeviceNotRegistered').map((t) => t.endpoint);
  }

  return {
    async send(targets) {
      const dead: string[] = [];
      for (const t of targets.filter((t) => t.kind === 'web')) {
        if (!(await sendWeb(t))) dead.push(t.endpoint);
      }
      dead.push(...(await sendExpo(targets.filter((t) => t.kind === 'expo'))));
      return dead;
    },
  };
}

const KINDS = new Set(['web', 'expo']);

export async function registerPush(db: Db, me: string, kind: string, endpoint: string, keys: unknown): Promise<void> {
  if (!KINDS.has(kind)) throw new ApiError(400, '22023', 'bad kind');
  if (!endpoint || endpoint.length > 2048) throw new ApiError(400, '22023', 'bad endpoint');
  const safeKeys =
    keys && typeof keys === 'object'
      ? Object.fromEntries(Object.entries(keys as Record<string, unknown>).filter(([, v]) => typeof v === 'string' && v.length < 512))
      : null;
  // An endpoint belongs to one account: re-registering moves it.
  await db.query(
    `insert into push_targets (endpoint, user_id, kind, keys) values ($1, $2, $3, $4)
     on conflict (endpoint) do update set user_id = excluded.user_id, kind = excluded.kind, keys = excluded.keys, created_at = now()`,
    [endpoint, me, kind, safeKeys ? JSON.stringify(safeKeys) : null],
  );
}

export async function unregisterPush(db: Db, me: string, endpoint: string): Promise<void> {
  await db.query('delete from push_targets where endpoint = $1 and user_id = $2', [endpoint, me]);
}

export async function targetsOf(db: Db, me: string): Promise<{ endpoint: string; kind: string }[]> {
  return db.query('select endpoint, kind from push_targets where user_id = $1', [me]);
}

/** One ping per partner per 30 seconds, however many messages arrive. */
async function claimSlot(db: Db, userId: string): Promise<boolean> {
  const rows = await db.query(
    `insert into push_throttle (user_id, last_sent) values ($1, now())
     on conflict (user_id) do update set last_sent = now()
       where push_throttle.last_sent < now() - make_interval(secs => $2)
     returning user_id`,
    [userId, THROTTLE_MS / 1000],
  );
  return rows.length > 0;
}

export async function notifyPartner(db: Db, sender: PushSender, me: string, spaceId: string): Promise<number> {
  if (!(await isMember(db, spaceId, me))) throw notMember();
  let sent = 0;
  for (const userId of (await memberIds(db, spaceId)).filter((id) => id !== me)) {
    if (!(await claimSlot(db, userId))) continue;
    const targets = await db.query<Target>('select endpoint, kind, keys from push_targets where user_id = $1', [userId]);
    const dead = await sender.send(targets);
    if (dead.length) await db.query('delete from push_targets where endpoint = any($1)', [dead]);
    sent += targets.length - dead.length;
  }
  return sent;
}
