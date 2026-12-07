import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, it } from 'node:test';
import { inviteToken, setup, sha, signUp, type User } from './helpers.ts';

type Msg = { t: string; [k: string]: unknown };

/** A socket that keeps every message so tests can wait for the one they expect. */
function connect(url: string) {
  const ws = new WebSocket(url);
  const inbox: Msg[] = [];
  const waiters: (() => void)[] = [];
  let closed: number | null = null;
  ws.onmessage = (e) => {
    inbox.push(JSON.parse(String(e.data)));
    waiters.splice(0).forEach((w) => w());
  };
  ws.onclose = (e) => {
    closed = e.code;
    waiters.splice(0).forEach((w) => w());
  };
  const opened = new Promise((resolve) => (ws.onopen = resolve));

  return {
    send: async (msg: object) => {
      await opened;
      ws.send(JSON.stringify(msg));
    },
    async next(match: (m: Msg) => boolean, ms = 2000): Promise<Msg> {
      const deadline = Date.now() + ms;
      for (;;) {
        const i = inbox.findIndex(match);
        if (i >= 0) return inbox.splice(i, 1)[0];
        if (closed !== null) throw new Error(`closed ${closed}`);
        if (Date.now() > deadline) throw new Error('timed out');
        await new Promise<void>((r) => {
          waiters.push(r);
          setTimeout(r, 50);
        });
      }
    },
    async closedWith(ms = 2000): Promise<number> {
      const deadline = Date.now() + ms;
      while (closed === null && Date.now() < deadline) await new Promise((r) => setTimeout(r, 20));
      return closed ?? -1;
    },
    has: (match: (m: Msg) => boolean) => inbox.some(match),
    close: () => ws.close(),
  };
}

describe('live updates', () => {
  let env: Awaited<ReturnType<typeof setup>>;
  let url: string;
  let alice: User;
  let bob: User;
  let eve: User;
  const space = randomUUID();
  const topic = `p:${'ab'.repeat(20)}`;

  before(async () => {
    env = await setup();
    await env.app.listen({ host: '127.0.0.1', port: 0 });
    const addr = env.app.server.address() as { port: number };
    url = `ws://127.0.0.1:${addr.port}/v1/live`;
    [alice, bob, eve] = [await signUp(env.app), await signUp(env.app), await signUp(env.app)];
    await alice.call('POST', `/v1/spaces/${space}`);
    const t = inviteToken();
    await alice.call('POST', `/v1/spaces/${space}/invites`, { tokenHash: sha(t) });
    await bob.call('POST', `/v1/spaces/${space}/join`, { token: t });
  });
  after(() => env.close());

  it('closes sockets with a bad token', async () => {
    const s = connect(url);
    await s.send({ t: 'auth', token: 'nope' });
    assert.equal(await s.closedWith(), 4001);
  });

  it('closes sockets that talk before signing in', async () => {
    const s = connect(url);
    await s.send({ t: 'sub', space });
    assert.equal(await s.closedWith(), 4001);
  });

  it('tells members about new events and keeps outsiders out', async () => {
    const b = connect(url);
    const e = connect(url);
    await b.send({ t: 'auth', token: bob.token });
    await e.send({ t: 'auth', token: eve.token });
    await b.next((m) => m.t === 'ready');
    await e.next((m) => m.t === 'ready');
    await b.send({ t: 'sub', space });
    await b.send({ t: 'unread' });
    await e.send({ t: 'sub', space });
    await e.next((m) => m.t === 'error' && m.code === '42501');
    await new Promise((r) => setTimeout(r, 50));

    await alice.call('POST', '/v1/events', { events: [{ spaceId: space, clientId: randomUUID(), body: '0.a' }] });
    await b.next((m) => m.t === 'events' && m.space === space);
    await b.next((m) => m.t === 'unread');
    await new Promise((r) => setTimeout(r, 100));
    assert.equal(e.has((m) => m.t === 'events'), false);
    b.close();
    e.close();
  });

  it('shares presence and typing between the two people only', async () => {
    const a = connect(url);
    const b = connect(url);
    await a.send({ t: 'auth', token: alice.token });
    await b.send({ t: 'auth', token: bob.token });
    await a.next((m) => m.t === 'ready');
    await b.next((m) => m.t === 'ready');

    await a.send({ t: 'join', topic });
    await a.next((m) => m.t === 'presence' && m.online === false);
    await b.send({ t: 'join', topic });
    await a.next((m) => m.t === 'presence' && m.online === true);
    await b.next((m) => m.t === 'presence' && m.online === true);

    await b.send({ t: 'typing', topic, on: true });
    await a.next((m) => m.t === 'typing' && m.on === true);

    b.close();
    await a.next((m) => m.t === 'presence' && m.online === false);
    a.close();
  });

  it('stops updates to a partner who was removed', async () => {
    const b = connect(url);
    await b.send({ t: 'auth', token: bob.token });
    await b.next((m) => m.t === 'ready');
    await b.send({ t: 'sub', space });
    await new Promise((r) => setTimeout(r, 50));

    await alice.call('POST', `/v1/spaces/${space}/remove-partner`);
    await new Promise((r) => setTimeout(r, 50));
    await alice.call('POST', '/v1/events', { events: [{ spaceId: space, clientId: randomUUID(), body: '0.b' }] });
    await new Promise((r) => setTimeout(r, 150));
    assert.equal(b.has((m) => m.t === 'events'), false);
    b.close();
  });
});
