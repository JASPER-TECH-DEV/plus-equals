import { decodePayload, encodePayload } from './codec';
import { project } from './projection';
import type { EventRecord, Payload, SpaceEvent } from './types';

jest.mock('expo-crypto', () => {
  const c = jest.requireActual('crypto');
  return { getRandomBytes: (n: number) => new Uint8Array(c.randomBytes(n)), randomUUID: () => c.randomUUID() };
});

const key = (fill: number) => new Uint8Array(32).fill(fill);

function record(body: string, clientId = 'c1', spaceId = 's1'): EventRecord {
  return { clientId, spaceId, seq: 1, author: 'u1', body, createdAt: 1, quiet: false };
}

describe('event codec', () => {
  const ring = { epoch: 0, keys: { 0: key(1) } };

  it('round-trips a payload', () => {
    const payload: Payload = { t: 'msg', id: 'm1', text: 'hi ✓' };
    expect(decodePayload(ring, record(encodePayload(ring, 's1', 'c1', payload)))).toEqual(payload);
  });

  it('rejects events moved to another space or id', () => {
    const body = encodePayload(ring, 's1', 'c1', { t: 'open' });
    expect(decodePayload(ring, record(body, 'c2'))).toBeNull();
    expect(decodePayload(ring, record(body, 'c1', 's2'))).toBeNull();
  });

  it('opens old epochs after rotation and ignores unknown ones', () => {
    const body = encodePayload(ring, 's1', 'c1', { t: 'open' });
    const rotated = { epoch: 1, keys: { 0: key(1), 1: key(2) } };
    expect(decodePayload(rotated, record(body))).toEqual({ t: 'open' });
    expect(decodePayload({ epoch: 1, keys: { 1: key(2) } }, record(body))).toBeNull();
  });
});

let n = 0;
const ev = (payload: Payload, mine = true): SpaceEvent => ({
  clientId: `e${++n}`,
  seq: n,
  author: mine ? 'me' : 'them',
  mine,
  at: n * 1000,
  payload,
});

describe('projection', () => {
  it('builds notes, messages and deletions', () => {
    const state = project([
      ev({ t: 'note.put', id: 'n1', title: 'Flat', body: 'a' }),
      ev({ t: 'note.put', id: 'n1', title: 'Flat', body: 'b' }, false),
      ev({ t: 'msg', id: 'm1', text: 'hello' }),
      ev({ t: 'msg', id: 'm2', text: 'hey' }, false),
      ev({ t: 'msg.del', id: 'm2' }),
      ev({ t: 'msg.del', id: 'm1' }),
    ]);
    expect(state.notes).toEqual([expect.objectContaining({ id: 'n1', body: 'b', editedByMe: false })]);
    expect(state.messages.find((m) => m.id === 'm1')?.deleted).toBe(true);
    expect(state.messages.find((m) => m.id === 'm2')?.deleted).toBe(false);
  });

  it('applies edits and reactions from the right person only', () => {
    const state = project([
      ev({ t: 'msg', id: 'm1', text: 'helo' }),
      ev({ t: 'msg.edit', id: 'm1', text: 'hello' }),
      ev({ t: 'msg.edit', id: 'm1', text: 'forged' }, false),
      ev({ t: 'msg.react', id: 'm1', emoji: '❤️' }, false),
      ev({ t: 'msg.react', id: 'm1', emoji: '😂' }),
      ev({ t: 'msg.react', id: 'm1', emoji: null }),
    ]);
    const m = state.messages[0];
    expect(m).toMatchObject({ text: 'hello', edited: true, reactions: { theirs: '❤️' } });
    expect(m.reactions.mine).toBeUndefined();
  });

  it('collapses repeated edits of one note in the activity log', () => {
    const state = project([
      ev({ t: 'note.put', id: 'n9', title: 'Plan', body: '1' }, false),
      ev({ t: 'note.put', id: 'n9', title: 'Plan', body: '12' }, false),
      ev({ t: 'note.put', id: 'n9', title: 'Plan', body: '123' }, false),
      ev({ t: 'open' }, false),
    ]);
    expect(state.activity.map((a) => a.type)).toEqual(['opened', 'note-edited']);
  });
});
