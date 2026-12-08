import { describe, expect, it } from 'vitest';
import type { Snapshot } from '../../src/core/merge';
import type { Expense, Group, Member } from '../../src/core/types';
import { createTripFilesStore, DELETED_FILE, LEGACY_FILE, splitByTrip, tripFileName, type FileRef, type FileStore } from '../../src/data/cloud/tripFiles';
import { RemoteError } from '../../src/data/sync';

/** An in-memory cloud folder that counts each operation. */
function memoryFolder() {
  const files = new Map<string, { name: string; text: string; version: number }>();
  const ops = { create: 0, update: 0, rename: 0, remove: 0, read: 0 };
  let n = 0;
  const ref = (id: string): FileRef => ({ id, name: files.get(id)!.name, version: String(files.get(id)!.version) });
  const fs: FileStore = {
    async list() { return [...files.keys()].map(ref); },
    async read(f) { ops.read++; const x = files.get(f.id); return x ? JSON.parse(x.text) : null; },
    async create(name, text) { ops.create++; const id = `f${++n}`; files.set(id, { name, text, version: 1 }); return ref(id); },
    async update(f, text) {
      ops.update++;
      const x = files.get(f.id);
      if (!x) throw new RemoteError(404);
      x.text = text; x.version++; return ref(f.id);
    },
    async rename(f, name) {
      ops.rename++;
      if ([...files.values()].some((x) => x.name === name)) throw new RemoteError(409, 'to/conflict');
      files.get(f.id)!.name = name; return ref(f.id);
    },
    async remove(f) { ops.remove++; files.delete(f.id); },
  };
  const names = () => [...files.values()].map((x) => x.name).sort();
  const content = (name: string) => JSON.parse([...files.values()].find((x) => x.name === name)!.text) as Snapshot;
  return { fs, files, ops, names, content };
}

const DAY = Date.UTC(2026, 11, 8, 9);
const group = (id: string, name: string, extra: Partial<Group> = {}): Group =>
  ({ id, name, icon: '🏝', color: '#f00', currency: 'KWD', createdAt: DAY, updatedAt: DAY, rev: 1, deleted: false, ...extra });
const member = (id: string, groupId: string, extra: Partial<Member> = {}): Member =>
  ({ id, groupId, name: id, joinOrder: 0, joinedAt: 0, updatedAt: DAY, rev: 1, deleted: false, ...extra });
const expense = (id: string, groupId: string, extra: Partial<Expense> = {}): Expense =>
  ({ id, groupId, payerId: 'm', amountMinor: 100, description: '', category: 'food', occurredAt: DAY, forAll: true, participantIds: ['m'], seq: 0, updatedAt: DAY, rev: 1, deleted: false, ...extra });
const snap = (p: Partial<Snapshot>): Snapshot => ({ schema: 1, groups: [], members: [], expenses: [], settlements: [], exportedAt: 0, ...p });

describe('tripFileName', () => {
  it('is "<name> - <creation date>.json", keeping Arabic and dropping characters no system accepts', () => {
    expect(tripFileName({ name: 'سفر', createdAt: DAY })).toBe('سفر - 2026-12-08.json');
    expect(tripFileName({ name: ' a/b:c*?"<>|  d ', createdAt: DAY })).toBe('a b c d - 2026-12-08.json');
    expect(tripFileName({ name: '...', createdAt: DAY })).toBe('Hesba - 2026-12-08.json');
    expect(tripFileName({ name: 'x'.repeat(200), createdAt: DAY })).toBe(`${'x'.repeat(60)} - 2026-12-08.json`);
  });
});

describe('splitByTrip', () => {
  it('gives each live trip its own complete file and puts deleted trips in hesba-deleted.json', () => {
    const parts = splitByTrip(snap({
      groups: [group('g1', 'Trip'), group('g2', 'Trip', { createdAt: DAY + 1 }), group('g3', 'Gone', { deleted: true })],
      members: [member('m1', 'g1'), member('m2', 'g2'), member('m3', 'g3', { deleted: true })],
      expenses: [expense('e1', 'g1', { updatedAt: DAY + 50 })],
    }));
    expect(parts.map((p) => p.name)).toEqual(['Trip - 2026-12-08.json', 'Trip - 2026-12-08 (2).json', DELETED_FILE]);
    expect(parts[0]!.snapshot).toMatchObject({ groups: [{ id: 'g1' }], members: [{ id: 'm1' }], expenses: [{ id: 'e1' }], exportedAt: DAY + 50 });
    expect(parts[2]!.snapshot).toMatchObject({ groups: [{ id: 'g3' }], members: [{ id: 'm3' }] });
  });
});

describe('trip files store', () => {
  const s1 = snap({ groups: [group('g1', 'سفر')], members: [member('m1', 'g1')] });

  it('writes one file per trip and reads them back merged', async () => {
    const f = memoryFolder();
    const st = createTripFilesStore(f.fs);
    expect(await st.read()).toBeNull();
    const s = snap({ ...s1, groups: [...s1.groups, group('g2', 'Beach')] });
    await st.write(s);
    expect(f.names()).toEqual(['Beach - 2026-12-08.json', 'سفر - 2026-12-08.json']);
    const back = await createTripFilesStore(f.fs).read();
    expect(back?.groups.map((g) => g.id).sort()).toEqual(['g1', 'g2']);
  });

  it('does not upload a trip that did not change', async () => {
    const f = memoryFolder();
    const st = createTripFilesStore(f.fs);
    await st.write(s1);
    await st.write({ ...s1, exportedAt: 999 });
    expect(f.ops).toMatchObject({ create: 1, update: 0 });
  });

  it('renaming a trip renames its file (matched by trip id, not by name)', async () => {
    const f = memoryFolder();
    const st = createTripFilesStore(f.fs);
    await st.write(s1);
    await st.write(snap({ ...s1, groups: [group('g1', 'Paris', { updatedAt: DAY + 5, rev: 2 })] }));
    expect(f.names()).toEqual(['Paris - 2026-12-08.json']);
    expect(f.content('Paris - 2026-12-08.json').groups[0]!.name).toBe('Paris');
  });

  it('moves the old all-in-one file into per-trip files, then removes it', async () => {
    const f = memoryFolder();
    await f.fs.create(LEGACY_FILE, JSON.stringify(s1));
    const st = createTripFilesStore(f.fs);
    const remote = await st.read();
    expect(remote?.groups[0]!.id).toBe('g1');
    await st.write(remote!);
    expect(f.names()).toEqual(['سفر - 2026-12-08.json']);
  });

  it('a deleted trip leaves its file for hesba-deleted.json', async () => {
    const f = memoryFolder();
    const st = createTripFilesStore(f.fs);
    await st.write(s1);
    await st.write(snap({ groups: [group('g1', 'سفر', { deleted: true, updatedAt: DAY + 9, rev: 2 })], members: [member('m1', 'g1', { deleted: true, updatedAt: DAY + 9 })] }));
    expect(f.names()).toEqual([DELETED_FILE]);
    expect(f.content(DELETED_FILE).groups[0]).toMatchObject({ id: 'g1', deleted: true });
  });

  it('leaves files that are not ours alone, and recreates a trip file removed by hand', async () => {
    const f = memoryFolder();
    await f.fs.create('notes.json', '{"hello":1}');
    const st = createTripFilesStore(f.fs);
    await st.write(s1);
    const id = [...f.files].find(([, x]) => x.name.startsWith('سفر'))![0];
    f.files.delete(id);
    await st.write(snap({ ...s1, members: [member('m1', 'g1', { name: 'new', updatedAt: DAY + 1 })] }));
    expect(f.names()).toEqual(['notes.json', 'سفر - 2026-12-08.json']);
  });

  it('keeps one file when two devices created the same trip file, removing the duplicate', async () => {
    const f = memoryFolder();
    await f.fs.create('سفر - 2026-12-08.json', JSON.stringify(s1));
    await f.fs.create('سفر - 2026-12-08 (1).json', JSON.stringify(s1));
    const st = createTripFilesStore(f.fs);
    await st.write((await st.read())!);
    expect(f.names()).toEqual(['سفر - 2026-12-08.json']);
  });

  it('reads only files whose version changed since the last read', async () => {
    const f = memoryFolder();
    const st = createTripFilesStore(f.fs);
    await st.write(s1);
    await st.read();
    expect(f.ops.read).toBe(0);
  });
});
