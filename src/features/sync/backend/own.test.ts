/// <reference types="node" />
/**
 * Runs the app's client against a real server. Start one with
 * `npm run serve:test` in server/, then run
 * `SYNC_TEST_URL=http://127.0.0.1:8799 npx jest own.test`.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { type IncomingMessage, request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { EventRecord } from '@/features/events/types';
import { ownBackend } from './own';
import type { Backend } from './types';

const mockDevices = [new Map<string, string>(), new Map<string, string>(), new Map<string, string>()];
let mockDevice = mockDevices[0];

jest.mock('@/shared/storage/store', () => {
  const get = async (k: string) => mockDevice.get(k) ?? null;
  const set = async (k: string, v: string) => void mockDevice.set(k, v);
  return { store: { getSecret: get, setSecret: set, getItem: get, setItem: set, removeItem: async (k: string) => void mockDevice.delete(k) } };
});

// The Expo test setup replaces fetch with a stub; talk to the server for real.
globalThis.fetch = ((input: string, init: RequestInit = {}) =>
  new Promise((resolve, reject) => {
    const request = input.startsWith('https:') ? httpsRequest : httpRequest;
    const req = request(input, { method: init.method ?? 'GET', headers: init.headers as Record<string, string> }, (res: IncomingMessage) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const body = Buffer.concat(chunks);
        resolve(new Response(body.length ? body : null, { status: res.statusCode, headers: { 'content-type': res.headers['content-type'] ?? '' } }));
      });
    });
    req.on('error', reject);
    if (init.body) req.write(typeof init.body === 'string' ? init.body : Buffer.from(init.body as ArrayBuffer));
    req.end();
  })) as typeof fetch;

const url = process.env.SYNC_TEST_URL;
const maybe = url ? describe : describe.skip;

const waitFor = async (check: () => boolean, ms = 3000) => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 25));
  }
};

const event = (spaceId: string, body: string): EventRecord => ({
  clientId: randomUUID(),
  spaceId,
  seq: null,
  author: null,
  body,
  createdAt: Date.now(),
  quiet: false,
});

maybe('own server client', () => {
  let alice: Backend;
  let bob: Backend;
  let eve: Backend;
  const space = randomUUID();

  beforeAll(async () => {
    [alice, bob, eve] = mockDevices.map(() => ownBackend(url!));
    for (const [i, b] of [alice, bob, eve].entries()) {
      mockDevice = mockDevices[i];
      await b.ensureUser();
    }
  });

  it('pairs two mockDevices with an invite', async () => {
    await alice.createSpace(space);
    const token = randomBytes(24).toString('base64url');
    await alice.createInvite(space, createHash('sha256').update(token).digest('hex'), 600);
    await expect(eve.joinSpace(space, 'wrong-token')).rejects.toMatchObject({ code: 'P0002' });
    await bob.joinSpace(space, token);
    expect(await alice.members(space)).toHaveLength(2);
    await expect(eve.createInvite(space, 'a'.repeat(64), 600)).rejects.toMatchObject({ code: '42501' });
  });

  it('delivers events live and counts them as unread', async () => {
    let online = false;
    let heard = 0;
    const stop = bob.watchSpace(space, { onEvents: () => heard++, onMembers: () => undefined, onState: (s) => (online = s) });
    await waitFor(() => online);

    const sent = await alice.pushEvents([event(space, '0.a'), event(space, '0.b')]);
    expect(sent).toHaveLength(2);
    expect(await alice.pushEvents(sent)).toHaveLength(0);
    await waitFor(() => heard > 0);

    const pulled = await bob.pullEvents(space, 0);
    expect(pulled.map((e) => e.body)).toEqual(['0.a', '0.b']);
    expect(await bob.unreadTotal()).toBe(2);
    await bob.markRead(space, pulled[1].seq!);
    expect(await bob.unreadTotal()).toBe(0);
    expect(await eve.pullEvents(space, 0)).toEqual([]);
    stop();
  });

  it('stores files for members only', async () => {
    const path = `${space}/${randomUUID()}`;
    const bytes = new Uint8Array([1, 2, 3, 4]);
    await alice.uploadFile(path, bytes);
    await alice.uploadFile(path, bytes);
    expect(Array.from(await bob.downloadFile(path))).toEqual([1, 2, 3, 4]);
    await expect(eve.downloadFile(path)).rejects.toThrow('media-unavailable');
    expect(await bob.listFiles(space)).toEqual([path]);
  });

  it('shares presence and typing', async () => {
    const topic = `p:${'cd'.repeat(20)}`;
    let aliceSees = false;
    let typing = false;
    const a = alice.presence(topic, 'a', { onOnline: (o) => (aliceSees = o), onTyping: (t) => (typing = t) });
    const b = bob.presence(topic, 'b', { onOnline: () => undefined, onTyping: () => undefined });
    await waitFor(() => aliceSees);
    // The join is sent once the socket is signed in; give it a moment before typing.
    await new Promise((r) => setTimeout(r, 100));
    b.typing(true);
    await waitFor(() => typing);
    b.stop();
    await waitFor(() => !aliceSees);
    a.stop();
  });

  it('removes the partner and deletes the space with the last one out', async () => {
    await alice.removePartner(space);
    expect(await bob.pullEvents(space, 0)).toEqual([]);
    expect(await alice.leaveSpace(space)).toBe(true);
  });
});
