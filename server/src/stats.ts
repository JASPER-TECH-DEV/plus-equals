// Usage numbers for the admin page.
//
// Everything here is counted from what the server already stores for sync:
// row counts, timestamps and sizes. Event bodies are sealed on the phones, so
// the server can't tell a message from a note, and nothing here tries to.
import { readFile } from 'node:fs/promises';
import type { Blobs } from './blobs.ts';
import type { Queryable } from './db.ts';

const DAYS = 30;
const WEEKS = 8;
// A finished APK download moves the whole file; anything smaller was cut off.
const MIN_APK_BYTES = 1_000_000;

export type Day = { day: string; spaces: number; partners: number; activeSpaces: number; downloads: number; visits: number };
export type Week = { week: string; spaces: number; partners: number; activeSpaces: number; downloads: number };

export type Stats = {
  generatedAt: string;
  accounts: { total: number; android: number; web: number; unknown: number };
  spaces: { total: number; paired: number; waiting: number; today: number; last7: number; last30: number };
  active: { users: { day: number; week: number; month: number }; spaces: { day: number; week: number; month: number } };
  synced: { events: number; eventBytes: number; eventsLast7: number; files: number; fileBytes: number };
  retention: { day7: Cohort; day30: Cohort };
  downloads: { total: number; last7: number; visits: number; visitsLast7: number; since: string | null } | null;
  days: Day[];
  weeks: Week[];
};

/** Spaces old enough to judge, and how many of those were still used after that many days. */
type Cohort = { eligible: number; kept: number };

const num = (v: unknown) => Number(v ?? 0);

/**
 * Reads the nginx log that the landing page writes without IPs, one line per
 * request: `<ISO time> <status> <bytes sent> <path>`.
 */
export async function readSiteLog(path: string): Promise<{ downloads: Map<string, number>; visits: Map<string, number> } | null> {
  let text: string;
  try {
    text = await readFile(path, 'utf8');
  } catch {
    return null;
  }
  const downloads = new Map<string, number>();
  const visits = new Map<string, number>();
  const bump = (map: Map<string, number>, day: string) => map.set(day, (map.get(day) ?? 0) + 1);
  for (const line of text.split('\n')) {
    const [time, status, bytes, path] = line.trim().split(' ');
    if (!path || status !== '200') continue;
    const day = time.slice(0, 10);
    if (path === '/calculator.apk' && Number(bytes) >= MIN_APK_BYTES) bump(downloads, day);
    else if (path === '/' || path === '/index.html') bump(visits, day);
  }
  return { downloads, visits };
}

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

function sumSince(map: Map<string, number>, since: string) {
  let total = 0;
  for (const [day, n] of map) if (day >= since) total += n;
  return total;
}

export async function collectStats(db: Queryable, blobs: Blobs, siteLog: string | null, now = new Date()): Promise<Stats> {
  const [accounts] = await db.query(`
    select count(*) as total,
           count(*) filter (where platform = 'android') as android,
           count(*) filter (where platform = 'web') as web
    from accounts`);

  const [spaces] = await db.query(`
    select count(*) as total,
           count(*) filter (where members >= 2) as paired,
           count(*) filter (where members < 2) as waiting,
           count(*) filter (where created_at >= date_trunc('day', now())) as today,
           count(*) filter (where created_at > now() - interval '7 days') as last7,
           count(*) filter (where created_at > now() - interval '30 days') as last30
    from (
      select s.created_at, count(m.user_id) as members
      from spaces s left join space_members m on m.space_id = s.id
      group by s.id
    ) t`);

  const [active] = await db.query(`
    select count(distinct author) filter (where created_at > now() - interval '1 day') as users_day,
           count(distinct author) filter (where created_at > now() - interval '7 days') as users_week,
           count(distinct author) as users_month,
           count(distinct space_id) filter (where created_at > now() - interval '1 day') as spaces_day,
           count(distinct space_id) filter (where created_at > now() - interval '7 days') as spaces_week,
           count(distinct space_id) as spaces_month
    from events
    where created_at > now() - interval '30 days'`);

  const [events] = await db.query(`
    select count(*) as total,
           coalesce(sum(octet_length(body)), 0) as bytes,
           count(*) filter (where created_at > now() - interval '7 days') as last7
    from events`);

  const [retention] = await db.query(`
    select count(*) filter (where s.created_at <= now() - interval '7 days') as eligible7,
           count(*) filter (where s.created_at <= now() - interval '7 days' and exists (
             select 1 from events e where e.space_id = s.id and e.created_at >= s.created_at + interval '7 days')) as kept7,
           count(*) filter (where s.created_at <= now() - interval '30 days') as eligible30,
           count(*) filter (where s.created_at <= now() - interval '30 days' and exists (
             select 1 from events e where e.space_id = s.id and e.created_at >= s.created_at + interval '30 days')) as kept30
    from spaces s`);

  // The creator joins in the same transaction that makes the space, so a
  // later join is a partner arriving.
  const series = (unit: 'day' | 'week', count: number) =>
    db.query(`
      select to_char(d, 'YYYY-MM-DD') as day,
             (select count(*) from spaces where created_at >= d and created_at < d + interval '1 ${unit}') as spaces,
             (select count(*) from space_members m join spaces s on s.id = m.space_id
                where m.joined_at > s.created_at and m.joined_at >= d and m.joined_at < d + interval '1 ${unit}') as partners,
             (select count(distinct space_id) from events where created_at >= d and created_at < d + interval '1 ${unit}') as active
      from generate_series(date_trunc('${unit}', now()) - interval '1 ${unit}' * ${count - 1},
                           date_trunc('${unit}', now()), interval '1 ${unit}') d
      order by d`);

  const [dayRows, weekRows, files, site] = await Promise.all([
    series('day', DAYS),
    series('week', WEEKS),
    blobs.usage(),
    siteLog ? readSiteLog(siteLog) : Promise.resolve(null),
  ]);

  const weekOf = (day: string, next: string | undefined) => (map: Map<string, number>) => {
    let total = 0;
    for (const [d, n] of map) if (d >= day && (!next || d < next)) total += n;
    return total;
  };

  const last7 = isoDay(new Date(now.getTime() - 6 * 86_400_000));
  const since = site ? [...site.downloads.keys(), ...site.visits.keys()].sort()[0] ?? null : null;

  return {
    generatedAt: now.toISOString(),
    accounts: {
      total: num(accounts.total),
      android: num(accounts.android),
      web: num(accounts.web),
      unknown: num(accounts.total) - num(accounts.android) - num(accounts.web),
    },
    spaces: {
      total: num(spaces.total),
      paired: num(spaces.paired),
      waiting: num(spaces.waiting),
      today: num(spaces.today),
      last7: num(spaces.last7),
      last30: num(spaces.last30),
    },
    active: {
      users: { day: num(active.users_day), week: num(active.users_week), month: num(active.users_month) },
      spaces: { day: num(active.spaces_day), week: num(active.spaces_week), month: num(active.spaces_month) },
    },
    synced: {
      events: num(events.total),
      eventBytes: num(events.bytes),
      eventsLast7: num(events.last7),
      files: files.files,
      fileBytes: files.bytes,
    },
    retention: {
      day7: { eligible: num(retention.eligible7), kept: num(retention.kept7) },
      day30: { eligible: num(retention.eligible30), kept: num(retention.kept30) },
    },
    downloads: site
      ? {
          total: [...site.downloads.values()].reduce((a, b) => a + b, 0),
          last7: sumSince(site.downloads, last7),
          visits: [...site.visits.values()].reduce((a, b) => a + b, 0),
          visitsLast7: sumSince(site.visits, last7),
          since,
        }
      : null,
    days: dayRows.map((r) => {
      const day = String(r.day);
      return {
        day,
        spaces: num(r.spaces),
        partners: num(r.partners),
        activeSpaces: num(r.active),
        downloads: site?.downloads.get(day) ?? 0,
        visits: site?.visits.get(day) ?? 0,
      };
    }),
    weeks: weekRows.map((r, i) => {
      const week = String(r.day);
      const inWeek = weekOf(week, weekRows[i + 1] ? String(weekRows[i + 1].day) : undefined);
      return {
        week,
        spaces: num(r.spaces),
        partners: num(r.partners),
        activeSpaces: num(r.active),
        downloads: site ? inWeek(site.downloads) : 0,
      };
    }),
  };
}
