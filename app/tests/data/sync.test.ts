import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Snapshot } from '../../src/core/merge';
import { openDb, type HesbaDB } from '../../src/data/db';
import { createDriveStore } from '../../src/data/drive';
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

describe('drive store', () => {
  const snap: Snapshot = { schema: 1, groups: [], members: [], expenses: [], settlements: [], exportedAt: 1 };
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });

  it('read returns null when no file exists: searches by name among the files the app created (not trashed)', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(json({ files: [] }));
    const st = createDriveStore('cid', async () => 'tok');
    expect(await st.read()).toBeNull();
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).not.toContain('appDataFolder');
    expect(decodeURIComponent(String(url))).toContain("name='hesba-data.json' and trashed=false");
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer tok');
  });

  it('first write creates the visible Hesba folder, puts the file in it, then PATCHes the cached id', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ files: [] })) // find file
      .mockResolvedValueOnce(json({ files: [] })) // find folder
      .mockResolvedValueOnce(json({ id: 'DIR' })) // create folder
      .mockResolvedValueOnce(json({ id: 'F1' })) // create file
      .mockResolvedValueOnce(json({ id: 'F1' })); // patch
    const st = createDriveStore('cid', async () => 'tok');
    await st.write(snap);
    await st.write(snap);
    expect(decodeURIComponent(String(f.mock.calls[1]![0]))).toContain("name='Hesba' and mimeType='application/vnd.google-apps.folder' and trashed=false");
    expect(JSON.parse(f.mock.calls[2]![1]!.body as string)).toEqual({ name: 'Hesba', mimeType: 'application/vnd.google-apps.folder' });
    const meta = JSON.parse(await ((f.mock.calls[3]![1]!.body as FormData).get('metadata') as Blob).text()) as { parents: string[]; name: string };
    expect(meta).toMatchObject({ name: 'hesba-data.json', parents: ['DIR'] });
    expect(f.mock.calls[3]![1]!.method).toBe('POST');
    expect(String(f.mock.calls[4]![0])).toContain('/F1?uploadType=multipart');
    expect(f.mock.calls[4]![1]!.method).toBe('PATCH');
    expect(f).toHaveBeenCalledTimes(5);
  });

  it('reuses an existing Hesba folder instead of creating a second one', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ files: [] })) // find file (the user deleted it)
      .mockResolvedValueOnce(json({ files: [{ id: 'DIR' }] })) // folder still there
      .mockResolvedValueOnce(json({ id: 'F2' })); // create file
    await createDriveStore('c', async () => 't').write(snap);
    expect(f).toHaveBeenCalledTimes(3);
    expect(f.mock.calls[2]![1]!.method).toBe('POST');
  });

  it('stale cached id: 404 on read re-lists and returns the other file content', async () => {
    const other = { ...snap, exportedAt: 42 };
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ files: [{ id: 'OLD' }] })) // list
      .mockResolvedValueOnce(json(snap)) // read OLD
      .mockResolvedValueOnce(new Response('', { status: 404 })) // OLD gone
      .mockResolvedValueOnce(json({ files: [{ id: 'NEW' }] })) // re-list
      .mockResolvedValueOnce(json(other)); // read NEW
    const st = createDriveStore('c', async () => 't');
    await st.read();
    expect(await st.read()).toEqual(other);
    expect(String(f.mock.calls[4]![0])).toContain('/NEW?alt=media');
  });

  it('stale cached id: write after 404 PATCHes the re-listed id, not a new file', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(json({ files: [{ id: 'OLD' }] })) // list
      .mockResolvedValueOnce(new Response('', { status: 404 })) // PATCH OLD
      .mockResolvedValueOnce(json({ files: [{ id: 'NEW' }] })) // re-list
      .mockResolvedValueOnce(json({ id: 'NEW' })); // PATCH NEW
    await createDriveStore('c', async () => 't').write(snap);
    expect(f.mock.calls[3]![1]!.method).toBe('PATCH');
    expect(String(f.mock.calls[3]![0])).toContain('/NEW?uploadType=multipart');
  });

  it('reset() forgets the cached id', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => json({ files: [{ id: 'F' }] }));
    const st = createDriveStore('c', async () => 't');
    await st.read().catch(() => {}); // list + (unparseable) read
    st.reset!();
    await st.read().catch(() => {});
    expect(f.mock.calls.filter(([u]) => decodeURIComponent(String(u)).includes("name='hesba-data.json'"))).toHaveLength(2);
  });

  it('HTTP 401 becomes RemoteError(401); getToken rejection propagates', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('', { status: 401 }));
    await expect(createDriveStore('c', async () => 't').read()).rejects.toMatchObject({ status: 401 });
    const needs = new RemoteError(401);
    await expect(createDriveStore('c', async () => { throw needs; }).read()).rejects.toBe(needs);
  });
});
