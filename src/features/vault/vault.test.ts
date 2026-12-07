import { changeCode, createSpace, deleteNote, deleteSpace, listNotes, saveKeyring, saveNote, unlock } from './vault';

const mockMem = new Map<string, string>();

jest.mock('@/shared/storage/store', () => ({
  store: {
    getSecret: async (k: string) => mockMem.get('s:' + k) ?? null,
    setSecret: async (k: string, v: string) => void mockMem.set('s:' + k, v),
    getItem: async (k: string) => mockMem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockMem.set(k, v),
    removeItem: async (k: string) => void mockMem.delete(k),
  },
}));

jest.mock('expo-crypto', () => {
  const c = jest.requireActual('crypto');
  return {
    getRandomBytes: (n: number) => new Uint8Array(c.randomBytes(n)),
    randomUUID: () => c.randomUUID(),
  };
});

describe('vault', () => {
  it('creates, unlocks and rejects wrong codes', async () => {
    const space = await createSpace('1234', { name: 'Sara', accent: '#0f766e' });
    const again = await unlock('1234');
    expect(again?.id).toBe(space.id);
    expect(again?.meta.name).toBe('Sara');
    expect(again?.keyring.keys[0]).toEqual(space.keyring.keys[0]);
    expect(await unlock('1235')).toBeNull();
    await expect(createSpace('1234', { name: 'Dup', accent: '#000' })).rejects.toThrow('code-taken');
  });

  it('never stores codes, names or note text in readable form', async () => {
    const space = (await unlock('1234'))!;
    await saveNote(space, { id: 'n1', title: 'Flat checklist', body: 'Ask about heating', updatedAt: 1 });
    const disk = [...mockMem.values()].join('\n');
    for (const secret of ['1234', 'Sara', 'Flat checklist', 'heating']) expect(disk).not.toContain(secret);
  });

  it('round-trips notes and deletes them', async () => {
    const space = (await unlock('1234'))!;
    await saveNote(space, { id: 'n2', title: 'Budget', body: 'Rent 1,150 — ünïcödé ✓', updatedAt: 2 });
    expect((await listNotes(space)).map((n) => n.id)).toEqual(['n2', 'n1']);
    expect((await listNotes(space))[0].body).toBe('Rent 1,150 — ünïcödé ✓');
    await deleteNote(space, 'n1');
    expect((await listNotes(space)).map((n) => n.id)).toEqual(['n2']);
  });

  it('joins a shared space with the partner keyring', async () => {
    const mine = (await unlock('1234'))!;
    await expect(createSpace('9051', { name: 'Me', accent: '#000', join: { id: mine.id, keyring: mine.keyring } })).rejects.toThrow(
      'already-joined',
    );
  });

  it('keeps a rotated keyring', async () => {
    const space = (await unlock('1234'))!;
    const rotated = { epoch: 1, keys: { ...space.keyring.keys, 1: new Uint8Array(32).fill(7) } };
    await saveKeyring(space, rotated);
    expect((await unlock('1234'))!.keyring.epoch).toBe(1);
    expect((await unlock('1234'))!.keyring.keys[1]).toEqual(rotated.keys[1]);
  });

  it('changes code without touching content', async () => {
    const space = (await unlock('1234'))!;
    await createSpace('7777', { name: 'Omar', accent: '#be185d' });
    expect(await changeCode(space, '7777')).toBe('taken');
    expect(await changeCode(space, '480516')).toBe('ok');
    expect(await unlock('1234')).toBeNull();
    const moved = (await unlock('480516'))!;
    expect((await listNotes(moved)).map((n) => n.title)).toContain('Budget');
  });

  it('deletes a space and its notes', async () => {
    const space = (await unlock('480516'))!;
    await deleteSpace(space.id);
    expect(await unlock('480516')).toBeNull();
    expect((await unlock('7777'))?.meta.name).toBe('Omar');
  });
});
