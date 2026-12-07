import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { readSiteLog, type Stats } from '../src/stats.ts';
import { ADMIN_TOKEN, inviteToken, setup, sha, signUp } from './helpers.ts';

const stats = (env: Awaited<ReturnType<typeof setup>>, token?: string) =>
  env.app.inject({ method: 'GET', url: '/admin/stats', headers: token ? { authorization: `Bearer ${token}` } : {} });

describe('admin page', () => {
  it('shows numbers only with the admin key', async () => {
    const env = await setup();
    try {
      const user = await signUp(env.app);
      assert.equal((await stats(env)).statusCode, 401);
      assert.equal((await stats(env, 'not-the-key')).statusCode, 401);
      // A user's session is not an admin key.
      assert.equal((await stats(env, user.token)).statusCode, 401);
      const ok = await stats(env, ADMIN_TOKEN);
      assert.equal(ok.statusCode, 200);
      assert.equal(ok.headers['cache-control'], 'no-store');

      const page = await env.app.inject({ method: 'GET', url: '/admin' });
      assert.equal(page.statusCode, 200);
      assert.match(String(page.headers['content-security-policy']), /default-src 'none'/);
      assert.doesNotMatch(page.body, /\d{3,}/, 'the page itself holds no numbers');
    } finally {
      await env.close();
    }
  });

  it('counts spaces, partners, activity and devices', async () => {
    const env = await setup();
    try {
      const alice = await signUp(env.app);
      const bob = await signUp(env.app);
      const web = await env.app.inject({ method: 'POST', url: '/v1/accounts', headers: { origin: 'https://calc.example' } });
      assert.equal(web.statusCode, 200);

      const paired = randomUUID();
      const alone = randomUUID();
      await alice.call('POST', `/v1/spaces/${paired}`);
      await alice.call('POST', `/v1/spaces/${alone}`);
      const t = inviteToken();
      await alice.call('POST', `/v1/spaces/${paired}/invites`, { tokenHash: sha(t) });
      await bob.call('POST', `/v1/spaces/${paired}/join`, { token: t });
      const event = () => ({ spaceId: paired, clientId: randomUUID(), body: 'sealed' });
      await alice.call('POST', '/v1/events', { events: [event(), event()] });
      await bob.call('POST', '/v1/events', { events: [event()] });

      // An old space that was still used after a week, and one that wasn't.
      const kept = randomUUID();
      const dropped = randomUUID();
      await env.db.query(`insert into spaces (id, created_at) values ($1, now() - interval '10 days'), ($2, now() - interval '10 days')`, [kept, dropped]);
      await env.db.query(`insert into events (space_id, client_id, author, body, created_at) values ($1, $2, $3, 'x', now() - interval '1 day')`, [kept, randomUUID(), alice.id]);

      const s = (await stats(env, ADMIN_TOKEN)).json() as Stats;
      assert.deepEqual(s.accounts, { total: 3, android: 2, web: 1, unknown: 0 });
      assert.equal(s.spaces.total, 4);
      assert.equal(s.spaces.paired, 1);
      assert.equal(s.spaces.waiting, 3);
      assert.equal(s.spaces.today, 2);
      assert.deepEqual(s.active.users, { day: 2, week: 2, month: 2 });
      assert.deepEqual(s.active.spaces, { day: 1, week: 2, month: 2 });
      assert.equal(s.synced.events, 4);
      assert.deepEqual(s.retention.day7, { eligible: 2, kept: 1 });
      assert.equal(s.days.length, 30);
      assert.equal(s.weeks.length, 8);
      const today = s.days.at(-1)!;
      assert.equal(today.spaces, 2);
      assert.equal(today.partners, 1);
      assert.equal(s.downloads, null);
    } finally {
      await env.close();
    }
  });

  it('counts finished APK downloads and page views from the IP-less log', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pe-log-'));
    const log = join(dir, 'site.log');
    await writeFile(
      log,
      [
        '2026-12-06T10:00:00+00:00 200 47000000 /calculator.apk',
        '2026-12-07T09:00:00+00:00 200 47000000 /calculator.apk',
        '2026-12-07T09:01:00+00:00 200 120000 /calculator.apk',
        '2026-12-07T09:02:00+00:00 404 0 /calculator.apk',
        '2026-12-07T09:03:00+00:00 200 9000 /',
        '2026-12-07T09:04:00+00:00 304 0 /',
        'garbage',
        '',
      ].join('\n'),
    );
    try {
      const site = await readSiteLog(log);
      assert.deepEqual([...site!.downloads], [['2026-12-06', 1], ['2026-12-07', 1]]);
      assert.deepEqual([...site!.visits], [['2026-12-07', 1]]);
      assert.equal(await readSiteLog(join(dir, 'missing.log')), null);

      const env = await setup({ downloadLog: log });
      try {
        const s = (await stats(env, ADMIN_TOKEN)).json() as Stats;
        assert.equal(s.downloads?.total, 2);
        assert.equal(s.downloads?.since, '2026-12-06');
      } finally {
        await env.close();
      }
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
