// Runs the real crypto against an in-memory store.
const mockMem = new Map<string, string>();
jest.mock('../store', () => ({
  store: {
    getSecret: async (k: string) => mockMem.get('s:' + k) ?? null,
    setSecret: async (k: string, v: string) => void mockMem.set('s:' + k, v),
    getItem: async (k: string) => mockMem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockMem.set(k, v),
    removeItem: async (k: string) => void mockMem.delete(k),
  },
}));
jest.mock('expo-crypto', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const c = require('crypto');
  return {
    getRandomBytesAsync: async (n: number) => new Uint8Array(c.randomBytes(n)),
    randomUUID: () => c.randomUUID(),
  };
});

// eslint-disable-next-line import/first -- must come after jest.mock
import { changeCode, createSpace, deleteNote, deleteSpace, listNotes, saveNote, unlock } from '../vault';

describe('vault', () => {
  it('creates, unlocks and rejects wrong codes', async () => {
    const u = await createSpace('1234', { name: 'Sara', result: 'love', accent: '#0f766e' });
    const again = await unlock('1234');
    expect(again?.id).toBe(u.id);
    expect(again?.meta.name).toBe('Sara');
    expect(again?.meta.result).toBe('love');
    expect(await unlock('1235')).toBeNull();
    await expect(createSpace('1234', { name: 'Dup', accent: '#000' })).rejects.toThrow('code-taken');
  });

  it('never stores codes, names or note text in readable form', async () => {
    const u = (await unlock('1234'))!;
    await saveNote(u, { id: 'n1', title: 'Flat checklist', body: 'Ask about heating', updatedAt: 1 });
    const disk = [...mockMem.values()].join('\n');
    for (const secret of ['1234', 'Sara', 'love', 'Flat checklist', 'heating']) expect(disk).not.toContain(secret);
  });

  it('round-trips notes and deletes them', async () => {
    const u = (await unlock('1234'))!;
    await saveNote(u, { id: 'n2', title: 'Budget', body: 'Rent 1,150 — ünïcödé ✓', updatedAt: 2 });
    let notes = await listNotes(u);
    expect(notes.map((n) => n.id)).toEqual(['n2', 'n1']);
    expect(notes[0].body).toBe('Rent 1,150 — ünïcödé ✓');
    await deleteNote(u, 'n1');
    notes = await listNotes(u);
    expect(notes.map((n) => n.id)).toEqual(['n2']);
  });

  it('skips tampered notes instead of crashing', async () => {
    const u = (await unlock('1234'))!;
    const key = `cs:v1:notes:${u.id}`;
    const recs = JSON.parse(mockMem.get(key)!);
    recs[0].box.c = recs[0].box.c.replace(/^../, recs[0].box.c.startsWith('00') ? '11' : '00');
    mockMem.set(key, JSON.stringify(recs));
    expect(await listNotes(u)).toEqual([]);
  });

  it('changes code without touching content', async () => {
    const u = (await unlock('1234'))!;
    await saveNote(u, { id: 'n3', title: 'Keep me', body: '', updatedAt: 3 });
    await createSpace('7777', { name: 'Omar', result: "Mum's 60th", accent: '#be185d' });
    expect(await changeCode(u, '7777')).toBe('taken');
    expect(await changeCode(u, '480516')).toBe('ok');
    expect(await unlock('1234')).toBeNull();
    const moved = (await unlock('480516'))!;
    expect((await listNotes(moved)).map((n) => n.title)).toContain('Keep me');
  });

  it('deletes a space and its notes', async () => {
    const u = (await unlock('480516'))!;
    await deleteSpace(u.id);
    expect(await unlock('480516')).toBeNull();
    expect(mockMem.has(`cs:v1:notes:${u.id}`)).toBe(false);
    expect((await unlock('7777'))?.meta.name).toBe('Omar');
  });
});
