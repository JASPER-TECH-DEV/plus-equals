import { decodeInvite, encodeInvite, newInviteToken } from './invite';

jest.mock('expo-crypto', () => {
  const c = jest.requireActual('crypto');
  return { getRandomBytes: (n: number) => new Uint8Array(c.randomBytes(n)) };
});

const spaceId = '3f1c2d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';

describe('invite', () => {
  it('round-trips space id, token and every key', () => {
    const { token, hash } = newInviteToken();
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    const keyring = { epoch: 1, keys: { 0: new Uint8Array(32).fill(1), 1: new Uint8Array(32).fill(2) } };
    const decoded = decodeInvite(encodeInvite({ spaceId, token, keyring }));
    expect(decoded).toEqual({ spaceId, token, keyring });
  });

  it('rejects anything that is not a valid invite', () => {
    expect(decodeInvite('hello')).toBeNull();
    expect(decodeInvite(`pe1.not-a-uuid.abcdefghijklmnopqr.0:AAAA`)).toBeNull();
    expect(decodeInvite(`pe1.${spaceId}.abcdefghijklmnopqr.0:AAAA`)).toBeNull();
    expect(decodeInvite(`pe2.${spaceId}.abcdefghijklmnopqr.0:${'A'.repeat(43)}`)).toBeNull();
  });
});
