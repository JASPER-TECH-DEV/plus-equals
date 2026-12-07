// The same guarantees supabase/tests/rls.test.mjs checks, against this server.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { inviteToken, setup, sha, signUp, type User } from './helpers.ts';

describe('access rules', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  let alice: User;
  let bob: User;
  let eve: User;
  const space = randomUUID();
  const event = (body: string, quiet = false) => ({ spaceId: space, clientId: randomUUID(), body, quiet });

  before(async () => {
    env = await setup();
    [alice, bob, eve] = [await signUp(env.app), await signUp(env.app), await signUp(env.app)];
    assert.equal((await alice.call('POST', `/v1/spaces/${space}`)).status, 200);
  });
  after(() => env.close());

  it('lets the creator write and read events', async () => {
    const pushed = await alice.call('POST', '/v1/events', { events: [event('0.a')] });
    assert.equal(pushed.status, 200);
    const { body } = await alice.call('GET', `/v1/spaces/${space}/events`);
    assert.equal(body.length, 1);
    assert.equal(body[0].author, alice.id);
  });

  it('skips events it already has', async () => {
    const e = event('0.dup');
    assert.equal((await alice.call('POST', '/v1/events', { events: [e] })).body.length, 1);
    assert.equal((await alice.call('POST', '/v1/events', { events: [e] })).body.length, 0);
  });

  it('hides everything from non-members', async () => {
    assert.deepEqual((await eve.call('GET', `/v1/spaces/${space}/events`)).body, []);
    assert.deepEqual((await eve.call('GET', `/v1/spaces/${space}/members`)).body, []);
    const write = await eve.call('POST', '/v1/events', { events: [event('0.e')] });
    assert.equal(write.body.code, '42501');
  });

  it('stops anyone from taking over an existing space id', async () => {
    assert.equal((await eve.call('POST', `/v1/spaces/${space}`)).body.code, '23505');
  });

  it('does not let members forge the author', async () => {
    const res = await alice.call('POST', '/v1/events', { events: [{ ...event('0.x'), author: bob.id }] });
    assert.equal(res.body[0].author, alice.id);
  });

  it('joins with a valid invite exactly once', async () => {
    const t = inviteToken();
    assert.equal((await alice.call('POST', `/v1/spaces/${space}/invites`, { tokenHash: sha(t), ttlSeconds: 600 })).status, 200);
    assert.equal((await eve.call('POST', `/v1/spaces/${space}/join`, { token: 'wrong-token-value' })).body.code, 'P0002');
    assert.equal((await bob.call('POST', `/v1/spaces/${space}/join`, { token: t })).status, 200);
    assert.ok((await bob.call('GET', `/v1/spaces/${space}/events`)).body.length > 0);
    assert.equal((await eve.call('POST', `/v1/spaces/${space}/join`, { token: t })).body.code, 'P0002');
  });

  it('refuses a third member', async () => {
    const res = await alice.call('POST', `/v1/spaces/${space}/invites`, { tokenHash: sha(inviteToken()) });
    assert.equal(res.body.code, 'P0001');
  });

  it('counts unread events from the partner and clears them', async () => {
    await bob.call('POST', '/v1/events', { events: [event('0.y'), event('0.z', true)] });
    assert.equal((await alice.call('GET', '/v1/unread')).body.total, 1);
    const events = (await alice.call('GET', `/v1/spaces/${space}/events`)).body;
    await alice.call('POST', `/v1/spaces/${space}/read`, { seq: events.at(-1).seq });
    assert.equal((await alice.call('GET', '/v1/unread')).body.total, 0);
  });

  it('keeps files to members', async () => {
    const id = randomUUID();
    const bytes = Buffer.from('sealed bytes');
    assert.equal((await alice.call('PUT', `/v1/blobs/${space}/${id}`, bytes)).status, 201);
    assert.equal((await alice.call('PUT', `/v1/blobs/${space}/${id}`, bytes)).status, 409);
    assert.deepEqual((await bob.call('GET', `/v1/blobs/${space}/${id}`)).raw, bytes);
    assert.equal((await eve.call('GET', `/v1/blobs/${space}/${id}`)).status, 403);
    assert.equal((await eve.call('PUT', `/v1/blobs/${space}/${randomUUID()}`, bytes)).status, 403);
    assert.equal((await eve.call('DELETE', `/v1/blobs/${space}/${id}`)).status, 403);
    assert.deepEqual((await bob.call('GET', `/v1/blobs/${space}`)).body.names, [id]);
  });

  it('keeps push targets private and lets an endpoint move between accounts', async () => {
    const endpoint = `https://push.example/${randomUUID()}`;
    await alice.call('POST', '/v1/push', { kind: 'web', endpoint, keys: { p256dh: 'x', auth: 'y' } });
    const owner = async () => (await env.db.query<{ user_id: string }>('select user_id from push_targets where endpoint = $1', [endpoint]))[0]?.user_id;
    assert.equal(await owner(), alice.id);
    await eve.call('POST', '/v1/push', { kind: 'web', endpoint });
    assert.equal(await owner(), eve.id);
    await alice.call('DELETE', '/v1/push', { endpoint });
    assert.equal(await owner(), eve.id, 'only the owner can remove it');
    await eve.call('DELETE', '/v1/push', { endpoint });
    assert.equal(await owner(), undefined);
  });

  it('pings the partner at most once per 30 seconds', async () => {
    await bob.call('POST', '/v1/push', { kind: 'expo', endpoint: 'ExponentPushToken[bob]' });
    assert.equal((await alice.call('POST', `/v1/spaces/${space}/notify`)).body.sent, 1);
    assert.equal((await alice.call('POST', `/v1/spaces/${space}/notify`)).body.sent, 0);
    assert.equal((await eve.call('POST', `/v1/spaces/${space}/notify`)).body.code, '42501');
  });

  it('removes the partner, who then loses access', async () => {
    await alice.call('POST', `/v1/spaces/${space}/remove-partner`);
    assert.deepEqual((await bob.call('GET', `/v1/spaces/${space}/events`)).body, []);
    assert.equal((await bob.call('GET', `/v1/blobs/${space}`)).status, 403);
  });

  it('deletes the space and its files when the last member leaves', async () => {
    assert.equal((await alice.call('POST', `/v1/spaces/${space}/leave`)).body.deleted, true);
    const left = await env.db.query('select 1 from events where space_id = $1', [space]);
    assert.equal(left.length, 0);
  });
});
