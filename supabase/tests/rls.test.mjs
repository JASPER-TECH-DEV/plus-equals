// Runs against a local stack: `npx supabase start`, then `npm run test:backend`.
import { createClient } from '@supabase/supabase-js';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { before, describe, it } from 'node:test';

const URL = process.env.SUPABASE_URL ?? 'http://127.0.0.1:54321';
const KEY = process.env.SUPABASE_ANON_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';

async function user() {
  const client = createClient(URL, KEY, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInAnonymously();
  if (error) throw error;
  return { client, id: data.user.id };
}

const token = () => randomBytes(16).toString('base64url');
const sha = (s) => createHash('sha256').update(s).digest('hex');

async function rpc(client, fn, args) {
  const { data, error } = await client.rpc(fn, args);
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data;
}

describe('row level security', () => {
  let alice, bob, eve;
  const space = randomUUID();

  before(async () => {
    [alice, bob, eve] = await Promise.all([user(), user(), user()]);
    await rpc(alice.client, 'create_space', { p_space: space });
  });

  it('lets the creator write and read events', async () => {
    const { error } = await alice.client.from('events').insert({ space_id: space, client_id: randomUUID(), body: '0.x' });
    assert.equal(error, null);
    const { data } = await alice.client.from('events').select('seq, author').eq('space_id', space);
    assert.equal(data.length, 1);
    assert.equal(data[0].author, alice.id);
  });

  it('hides everything from non-members', async () => {
    const { data: events } = await eve.client.from('events').select('*').eq('space_id', space);
    assert.deepEqual(events, []);
    const { data: members } = await eve.client.from('space_members').select('*').eq('space_id', space);
    assert.deepEqual(members, []);
    const { error } = await eve.client.from('events').insert({ space_id: space, client_id: randomUUID(), body: '0.x' });
    assert.ok(error);
  });

  it('stops anyone from taking over an existing space id', async () => {
    await assert.rejects(rpc(eve.client, 'create_space', { p_space: space }), { code: '23505' });
  });

  it('does not let members forge the author', async () => {
    const { error } = await alice.client.from('events').insert({ space_id: space, client_id: randomUUID(), body: '0.x', author: bob.id });
    assert.ok(error);
  });

  it('joins with a valid invite exactly once', async () => {
    const t = token();
    await rpc(alice.client, 'create_invite', { p_space: space, p_token_hash: sha(t), p_ttl_seconds: 600 });
    await assert.rejects(rpc(eve.client, 'join_space', { p_space: space, p_token: 'wrong-token-value' }), { code: 'P0002' });
    await rpc(bob.client, 'join_space', { p_space: space, p_token: t });
    const { data } = await bob.client.from('events').select('seq').eq('space_id', space);
    assert.equal(data.length, 1);
    await assert.rejects(rpc(eve.client, 'join_space', { p_space: space, p_token: t }), { code: 'P0002' });
  });

  it('refuses a third member', async () => {
    await assert.rejects(rpc(alice.client, 'create_invite', { p_space: space, p_token_hash: sha(token()) }), { code: 'P0001' });
  });

  it('counts unread events from the partner and clears them', async () => {
    await bob.client.from('events').insert({ space_id: space, client_id: randomUUID(), body: '0.y' });
    await bob.client.from('events').insert({ space_id: space, client_id: randomUUID(), body: '0.z', quiet: true });
    assert.equal(await rpc(alice.client, 'unread_total', {}), 1);
    const { data } = await alice.client.from('events').select('seq').eq('space_id', space).order('seq', { ascending: false }).limit(1);
    await rpc(alice.client, 'mark_read', { p_space: space, p_seq: data[0].seq });
    assert.equal(await rpc(alice.client, 'unread_total', {}), 0);
  });

  it('keeps blobs to members', async () => {
    const path = `${space}/${randomUUID()}`;
    const bytes = new Uint8Array([1, 2, 3]);
    const up = await alice.client.storage.from('blobs').upload(path, bytes, { contentType: 'application/octet-stream' });
    assert.equal(up.error, null);
    const ok = await bob.client.storage.from('blobs').download(path);
    assert.equal(ok.error, null);
    const denied = await eve.client.storage.from('blobs').download(path);
    assert.ok(denied.error);
    const sneaky = await eve.client.storage.from('blobs').upload(`${space}/${randomUUID()}`, bytes, { contentType: 'application/octet-stream' });
    assert.ok(sneaky.error);
  });

  it('keeps push targets private and lets an endpoint move between accounts', async () => {
    const endpoint = `https://push.example/${randomUUID()}`;
    await rpc(alice.client, 'register_push', { p_kind: 'web', p_endpoint: endpoint, p_keys: { p256dh: 'x', auth: 'y' } });
    const { data: theirs } = await eve.client.from('push_targets').select('*').eq('endpoint', endpoint);
    assert.deepEqual(theirs, []);
    const { error } = await eve.client.from('push_targets').insert({ endpoint: `${endpoint}/2`, user_id: eve.id, kind: 'web' });
    assert.ok(error);
    await rpc(eve.client, 'register_push', { p_kind: 'web', p_endpoint: endpoint });
    const { data: mine } = await alice.client.from('push_targets').select('*').eq('endpoint', endpoint);
    assert.deepEqual(mine, []);
    await rpc(eve.client, 'unregister_push', { p_endpoint: endpoint });
  });

  it('removes the partner, who then loses access', async () => {
    await rpc(alice.client, 'remove_partner', { p_space: space });
    const { data } = await bob.client.from('events').select('seq').eq('space_id', space);
    assert.deepEqual(data, []);
  });

  it('deletes the space when the last member leaves', async () => {
    assert.equal(await rpc(alice.client, 'leave_space', { p_space: space }), true);
  });
});
