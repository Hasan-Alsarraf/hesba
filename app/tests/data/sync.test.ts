import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Snapshot } from '../../src/core/merge';
import { openDb, type HesbaDB } from '../../src/data/db';
import { createDriveFiles, createDriveStore } from '../../src/data/drive';
import { createRepo, type Repo } from '../../src/data/repo';
import { createSync, isValidSnapshot, RemoteError, type RemoteStore } from '../../src/data/sync';
import { loadFinance } from '../../src/ui/balances/finance';

/** One in-memory "Drive file" shared by both devices; failures can be injected. */
interface FakeStore {
  file: Snapshot | null; reads: number; writes: number; failRead: unknown; failWrite: unknown; delay: number; store: RemoteStore;
}
function fakeStore(): FakeStore {
  const s: FakeStore = {
    file: null as Snapshot | null,
    reads: 0,
    writes: 0,
    failRead: null as unknown,
    failWrite: null as unknown,
    delay: 0,
    store: {
      async read() {
        s.reads++;
        if (s.delay) await new Promise((r) => setTimeout(r, s.delay));
        if (s.failRead) throw s.failRead;
        return s.file === null ? null : (JSON.parse(JSON.stringify(s.file)) as Snapshot);
      },
      async write(x: Snapshot) {
        s.writes++;
        if (s.failWrite) throw s.failWrite;
        s.file = JSON.parse(JSON.stringify(x)) as Snapshot;
      },
    },
  };
  return s;
}

const G = { name: 'Trip', icon: '🏝', color: '#ff5e7a', currency: 'KWD' };
let dbA: HesbaDB, dbB: HesbaDB, A: Repo, B: Repo;

beforeEach(async () => {
  dbA = openDb('dev-A');
  dbB = openDb('dev-B');
  await Promise.all([dbA.open(), dbB.open()]);
  A = createRepo(dbA, new EventTarget());
  B = createRepo(dbB, new EventTarget());
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  await Promise.all([dbA.delete(), dbB.delete()]);
});

describe('two devices', () => {
  it('merges edits made offline on both devices into both sides', async () => {
    const remote = fakeStore();
    const sa = createSync(remote.store, A);
    const sb = createSync(remote.store, B);

    const g = await A.createGroup(G);
    await A.addMember(g.id, { name: 'A-member' }, 'now');
    await sa.syncNow();
    await sb.syncNow(); // B receives the group

    // Both go offline and edit different records.
    const aMember = (await B.listMembers(g.id))[0]!;
    await B.updateMember(aMember.id, { name: 'renamed on B' });
    await A.updateGroup(g.id, { name: 'renamed on A' });

    await sa.syncNow();
    await sb.syncNow();
    await sa.syncNow();

    for (const r of [A, B]) {
      expect((await r.getGroup(g.id))!.name).toBe('renamed on A');
      expect((await r.listMembers(g.id))[0]!.name).toBe('renamed on B');
    }
    expect(sa.state$.get()).toBe('ok');
    expect(typeof (await A.getSetting<number>('lastSyncAt'))).toBe('number');
  });

  it('member deleted on A while B adds an expense with them: finance works on both and sums to 0', async () => {
    const remote = fakeStore();
    const sa = createSync(remote.store, A);
    const sb = createSync(remote.store, B);
    const g = await A.createGroup(G);
    const p = await A.addMember(g.id, { name: 'P' }, 'now');
    const x = await A.addMember(g.id, { name: 'X' }, 'now');
    await sa.syncNow();
    await sb.syncNow();
    // Offline on both: A deletes X (no records on A), B records an expense that includes X.
    await A.deleteMember(x.id);
    await B.saveExpense({ groupId: g.id, payerId: p.id, participantIds: [p.id, x.id], amountMinor: 1000, description: 'd', category: 'food', occurredAt: Date.now(), forAll: true });
    await sa.syncNow();
    await sb.syncNow();
    await sa.syncNow();
    for (const r of [A, B]) {
      const { finance } = await loadFinance(r, g.id);
      expect(finance.balances.reduce((s, b) => s + b.net, 0)).toBe(0);
      expect(finance.balances.find((b) => b.memberId === x.id)?.net).toBe(-500);
      expect(finance.deletedIds.has(x.id)).toBe(true);
    }
  });

  it('a newer edit is never overwritten by an older one', async () => {
    const remote = fakeStore();
    const sa = createSync(remote.store, A);
    const sb = createSync(remote.store, B);
    const g = await A.createGroup(G);
    await sa.syncNow();
    await sb.syncNow();
    await B.updateGroup(g.id, { name: 'older' });
    await new Promise((r) => setTimeout(r, 5));
    await A.updateGroup(g.id, { name: 'newer' });
    await sa.syncNow(); // newer reaches Drive first
    await sb.syncNow(); // older device syncs later
    await sa.syncNow();
    expect((await A.getGroup(g.id))!.name).toBe('newer');
    expect((await B.getGroup(g.id))!.name).toBe('newer');
    expect(remote.file!.groups[0]!.name).toBe('newer');
  });

  it('a record deleted on one device stays deleted on the other', async () => {
    const remote = fakeStore();
    const sa = createSync(remote.store, A);
    const sb = createSync(remote.store, B);
    const g = await A.createGroup(G);
    const m = await A.addMember(g.id, { name: 'x' }, 'now');
    const e = await A.saveExpense({ groupId: g.id, payerId: m.id, participantIds: [m.id], amountMinor: 1000, description: 'd', category: 'food', occurredAt: Date.now(), forAll: true });
    await sa.syncNow();
    await sb.syncNow();
    await A.deleteExpense(e.id);
    await sa.syncNow();
    await sb.syncNow(); // B still had it live; must not resurrect it
    await sa.syncNow();
    expect(await A.listExpenses(g.id)).toHaveLength(0);
    expect(await B.listExpenses(g.id)).toHaveLength(0);
    expect(remote.file!.expenses[0]!.deleted).toBe(true);
  });
});

describe('failures leave local data untouched', () => {
  async function seeded() {
    const g = await A.createGroup(G);
    await A.addMember(g.id, { name: 'm' }, 'now');
    return { g, before: await A.exportSnapshot() };
  }

  it('network failure (TypeError) -> offline', async () => {
    const remote = fakeStore();
    remote.failRead = new TypeError('Failed to fetch');
    const { before } = await seeded();
    const s = createSync(remote.store, A);
    await s.syncNow();
    expect(s.state$.get()).toBe('offline');
    expect(await A.exportSnapshot()).toEqual({ ...before, exportedAt: expect.any(Number) });
    expect(remote.writes).toBe(0);
  });

  it('navigator.onLine === false -> offline without touching the network', async () => {
    const remote = fakeStore();
    vi.stubGlobal('navigator', { onLine: false });
    await seeded();
    const s = createSync(remote.store, A);
    await s.syncNow();
    expect(s.state$.get()).toBe('offline');
    expect(remote.reads).toBe(0);
  });

  it('HTTP 401 and 403 -> needsLogin', async () => {
    for (const status of [401, 403]) {
      const remote = fakeStore();
      remote.failRead = new RemoteError(status);
      await seeded();
      const s = createSync(remote.store, A);
      await s.syncNow();
      expect(s.state$.get()).toBe('needsLogin');
    }
  });

  it('other HTTP errors -> error', async () => {
    const remote = fakeStore();
    remote.failWrite = new RemoteError(500);
    const s = createSync(remote.store, A);
    await s.syncNow();
    expect(s.state$.get()).toBe('error');
  });

  it.each([
    ['wrong schema', { schema: 2, groups: [], members: [], expenses: [], settlements: [], exportedAt: 1 }],
    ['non-array collection', { schema: 1, groups: {}, members: [], expenses: [], settlements: [], exportedAt: 1 }],
    ['record without id', { schema: 1, groups: [{ updatedAt: 1, rev: 1, deleted: false }], members: [], expenses: [], settlements: [], exportedAt: 1 }],
    ['record with string updatedAt', { schema: 1, groups: [{ id: 'x', updatedAt: '5', rev: 1, deleted: false }], members: [], expenses: [], settlements: [], exportedAt: 1 }],
    ['record with non-boolean deleted', { schema: 1, groups: [{ id: 'x', updatedAt: 5, rev: 1, deleted: 0 }], members: [], expenses: [], settlements: [], exportedAt: 1 }],
    ['not an object', 'garbage'],
  ])('invalid remote (%s) -> error, nothing written anywhere', async (_n, bad) => {
    const remote = fakeStore();
    remote.file = bad as unknown as Snapshot;
    const { before } = await seeded();
    const s = createSync(remote.store, A);
    await s.syncNow();
    expect(s.state$.get()).toBe('error');
    expect(remote.writes).toBe(0);
    expect(remote.file).toBe(bad);
    expect(await A.exportSnapshot()).toEqual({ ...before, exportedAt: expect.any(Number) });
  });
});

describe('serialization', () => {
  it('calls during a run collapse into exactly one follow-up run', async () => {
    const remote = fakeStore();
    remote.delay = 10;
    await A.createGroup(G);
    const s = createSync(remote.store, A);
    const seen: string[] = [];
    s.state$.subscribe((v) => seen.push(v));
    await Promise.all([s.syncNow(), s.syncNow(), s.syncNow(), s.syncNow()]);
    expect(remote.reads).toBe(2);
    expect(seen.filter((v) => v === 'syncing')).toHaveLength(2);
    expect(s.state$.get()).toBe('ok');
  });
});

describe('edit during a sync', () => {
  it('survives locally and is uploaded by the follow-up run', async () => {
    const remote = fakeStore();
    const g = await A.createGroup(G);
    const s = createSync(remote.store, A);
    const origRead = remote.store.read;
    let edited = false;
    remote.store.read = async () => {
      const r = await origRead();
      if (!edited) { edited = true; await A.updateGroup(g.id, { name: 'edited mid-sync' }); }
      return r;
    };
    await s.syncNow();
    await s.syncNow();
    expect((await A.getGroup(g.id))!.name).toBe('edited mid-sync');
    expect(remote.file!.groups[0]!.name).toBe('edited mid-sync');
  });
});

describe('isValidSnapshot', () => {
  it('accepts a real export', async () => {
    await A.createGroup(G);
    expect(isValidSnapshot(await A.exportSnapshot())).toBe(true);
  });
});

describe('drive files', () => {
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
  const files = () => createDriveFiles(async () => 'tok');

  it('lists only the json files the app created (not trashed, not folders), following pages', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ files: [{ id: 'A', name: 'سفر - 2026-12-08.json', version: '3' }, { id: 'X', name: 'photo.png' }], nextPageToken: 'P2' }))
      .mockResolvedValueOnce(json({ files: [{ id: 'B', name: 'hesba-deleted.json', version: '1' }] }));
    expect(await files().list()).toEqual([
      { id: 'A', name: 'سفر - 2026-12-08.json', version: '3' },
      { id: 'B', name: 'hesba-deleted.json', version: '1' },
    ]);
    const url = decodeURIComponent(String(f.mock.calls[0]![0]));
    expect(url).toContain("mimeType!='application/vnd.google-apps.folder' and trashed=false");
    expect(url).not.toContain('appDataFolder');
    expect(String(f.mock.calls[1]![0])).toContain('pageToken=P2');
    expect((f.mock.calls[0]![1]!.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('creates a file inside the visible Hesba folder, making the folder when it is missing', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ files: [] })) // find folder
      .mockResolvedValueOnce(json({ id: 'DIR' })) // create folder
      .mockResolvedValueOnce(json({ id: 'F1', name: 'سفر - 2026-12-08.json', version: '1' }));
    expect(await files().create('سفر - 2026-12-08.json', '{}')).toMatchObject({ id: 'F1' });
    expect(decodeURIComponent(String(f.mock.calls[0]![0]))).toContain("name='Hesba' and mimeType='application/vnd.google-apps.folder' and trashed=false");
    expect(JSON.parse(f.mock.calls[1]![1]!.body as string)).toEqual({ name: 'Hesba', mimeType: 'application/vnd.google-apps.folder' });
    const meta = JSON.parse(await ((f.mock.calls[2]![1]!.body as FormData).get('metadata') as Blob).text()) as object;
    expect(meta).toMatchObject({ name: 'سفر - 2026-12-08.json', parents: ['DIR'] });
  });

  it('reuses an existing Hesba folder', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ files: [{ id: 'DIR' }] }))
      .mockResolvedValueOnce(json({ id: 'F2', name: 'a.json' }));
    await files().create('a.json', '{}');
    expect(f).toHaveBeenCalledTimes(2);
  });

  it('updates, renames and trashes (never deletes for good)', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ id: 'F', name: 'b.json', version: '2' }));
    const ref = { id: 'F', name: 'a.json' };
    await files().update(ref, '{"x":1}');
    await files().rename(ref, 'b.json');
    await files().remove(ref);
    expect(String(f.mock.calls[0]![0])).toContain('/upload/drive/v3/files/F?uploadType=media');
    expect(f.mock.calls[0]![1]).toMatchObject({ method: 'PATCH', body: '{"x":1}' });
    expect(JSON.parse(f.mock.calls[1]![1]!.body as string)).toEqual({ name: 'b.json' });
    expect(JSON.parse(f.mock.calls[2]![1]!.body as string)).toEqual({ trashed: true });
  });

  it('read: a gone file is null; 404 on update and 401 anywhere become RemoteError', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response('', { status: 404 }))
      .mockResolvedValueOnce(new Response('', { status: 401 }));
    expect(await files().read({ id: 'F', name: 'a.json' })).toBeNull();
    await expect(files().update({ id: 'F', name: 'a.json' }, '{}')).rejects.toMatchObject({ status: 404 });
    await expect(files().list()).rejects.toMatchObject({ status: 401 });
    const needs = new RemoteError(401);
    await expect(createDriveStore('c', async () => { throw needs; }).read()).rejects.toBe(needs);
  });
});
