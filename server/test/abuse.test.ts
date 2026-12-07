import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';
import { Sessions } from '../src/accounts.ts';
import { JWT_SECRET, setup, signUp } from './helpers.ts';

describe('sessions', () => {
  it('rejects forged, tampered and expired tokens', async () => {
    const env = await setup();
    try {
      const user = await signUp(env.app);
      const get = (token: string) =>
        env.app.inject({ method: 'GET', url: '/v1/unread', headers: { authorization: `Bearer ${token}` } });

      assert.equal((await get(user.token)).statusCode, 200);
      assert.equal((await get(new Sessions('another-secret-that-is-long-enough!!').sign(user.id).token)).statusCode, 401);
      const [head, , sig] = user.token.split('.');
      const body = Buffer.from(JSON.stringify({ sub: randomUUID(), exp: 9_999_999_999 })).toString('base64url');
      assert.equal((await get(`${head}.${body}.${sig}`)).statusCode, 401);
      const old = new Sessions(JWT_SECRET).sign(user.id, Date.now() - 2 * 3600_000).token;
      assert.equal((await get(old)).statusCode, 401);
      assert.equal((await env.app.inject({ method: 'GET', url: '/v1/unread' })).statusCode, 401);
    } finally {
      await env.close();
    }
  });

  it('refuses a wrong secret the same way as an unknown account', async () => {
    const env = await setup();
    try {
      const user = await signUp(env.app);
      const wrong = await env.app.inject({ method: 'POST', url: '/v1/session', payload: { id: user.id, secret: 'x'.repeat(43) } });
      const unknown = await env.app.inject({ method: 'POST', url: '/v1/session', payload: { id: randomUUID(), secret: user.secret } });
      assert.equal(wrong.statusCode, 401);
      assert.deepEqual(wrong.json(), unknown.json());
    } finally {
      await env.close();
    }
  });
});

describe('limits', () => {
  it('rate limits each account', async () => {
    const env = await setup({ rateLimit: 5 });
    try {
      const user = await signUp(env.app);
      const codes = [];
      for (let i = 0; i < 7; i++) codes.push((await user.call('GET', '/v1/unread')).status);
      assert.deepEqual(codes.slice(-2), [429, 429]);
    } finally {
      await env.close();
    }
  });

  it('refuses bad ids, oversized events and files that would fill the disk', async () => {
    const env = await setup({ minFreeBytes: Number.MAX_SAFE_INTEGER });
    try {
      const user = await signUp(env.app);
      const space = randomUUID();
      await user.call('POST', `/v1/spaces/${space}`);
      assert.equal((await user.call('GET', '/v1/spaces/not-a-uuid/events')).status, 400);
      assert.equal((await user.call('GET', `/v1/blobs/${space}/..%2F..%2Fetc`)).status, 400);
      const big = { spaceId: space, clientId: randomUUID(), body: 'x'.repeat(70_000) };
      assert.equal((await user.call('POST', '/v1/events', { events: [big] })).status, 400);
      assert.equal((await user.call('PUT', `/v1/blobs/${space}/${randomUUID()}`, Buffer.alloc(10))).status, 507);
    } finally {
      await env.close();
    }
  });

  it('accepts only reads while the data is being moved', async () => {
    const env = await setup({ readOnly: true });
    try {
      assert.equal((await env.app.inject({ method: 'POST', url: '/v1/accounts' })).statusCode, 503);
      assert.equal((await env.app.inject({ method: 'GET', url: '/v1/config' })).json().readOnly, true);
    } finally {
      await env.close();
    }
  });
});

describe('browsers', () => {
  it('lets only the listed web origins call the API', async () => {
    const env = await setup();
    try {
      const preflight = (origin: string) =>
        env.app.inject({
          method: 'OPTIONS',
          url: '/v1/unread',
          headers: { origin, 'access-control-request-method': 'GET', 'access-control-request-headers': 'authorization' },
        });

      const allowed = await preflight('https://calc.example');
      assert.equal(allowed.headers['access-control-allow-origin'], 'https://calc.example');
      assert.match(String(allowed.headers['access-control-allow-headers']), /authorization/i);

      const other = await preflight('https://evil.example');
      assert.equal(other.headers['access-control-allow-origin'], undefined);
    } finally {
      await env.close();
    }
  });
});
