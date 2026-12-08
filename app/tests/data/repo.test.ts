import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { defaultParticipants } from '../../src/core/membership';
import { db } from '../../src/data/db';
import {
  repo, normalizePhone, RepoError, changeBus, getDeviceId, getSetting, setSetting,
  isCurrencyLocked, listGroups, listMembers, listExpenses, listSettlements, previewJoinFromStart, getGroup,
} from '../../src/data/repo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const G = { name: 'Trip', icon: '🏝', color: '#ff5e7a', currency: 'KWD' };
const exp = (groupId: string, payerId: string, participantIds: string[], extra: object = {}) => ({
  groupId, payerId, participantIds, amountMinor: 3000, description: 'x', category: 'food' as const,
  occurredAt: Date.now(), forAll: true, ...extra,
});

describe('normalizePhone', () => {
  it('adds +965 and strips spaces', () => {
    expect(normalizePhone('5555 1234')).toBe('+96555551234');
    // As contact apps hand it over: no-break space, direction marks, dots.
    expect(normalizePhone('\u202a+965\u00a06660.4341\u202c')).toBe('+96566604341');
  });
  it('handles 00 prefix, +, dashes, parentheses, Arabic digits', () => {
    expect(normalizePhone('0044 (20) 7946-0958')).toBe('+442079460958');
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalizePhone('٥٥٥٥ ١٢٣٤')).toBe('+96555551234');
    expect(normalizePhone('۵۵۵۵۱۲۳۴')).toBe('+96555551234');
  });
});

describe('groups', () => {
  it('creates with rev 1 and blocks currency change once an expense exists', async () => {
    const g = await repo.createGroup(G);
    expect(g.rev).toBe(1);
    expect(g.deleted).toBe(false);
    const m = await repo.addMember(g.id, { name: 'A' }, 'now');
    await repo.updateGroup(g.id, { currency: 'USD' }); // allowed: no expenses
    await repo.updateGroup(g.id, { currency: 'KWD' });
    const e = await repo.saveExpense(exp(g.id, m.id, [m.id]));
    await expect(repo.updateGroup(g.id, { currency: 'USD' })).rejects.toThrow();
    await repo.deleteExpense(e.id);
    await expect(repo.updateGroup(g.id, { currency: 'USD' })).rejects.toThrow(); // soft-deleted still counts
    await repo.updateGroup(g.id, { name: 'Renamed', currency: 'KWD' });
    const cur = await getGroup(g.id);
    expect(cur?.name).toBe('Renamed');
    expect(cur?.rev).toBeGreaterThan(2);
  });
  it('ignores protected keys and touches strictly increasing updatedAt', async () => {
    const g = await repo.createGroup(G);
    await repo.updateGroup(g.id, { id: 'zzz', rev: 99, deleted: true } as never);
    const a = (await getGroup(g.id))!;
    expect(a.id).toBe(g.id);
    expect(a.deleted).toBe(false);
    expect(a.rev).toBe(2);
    await repo.updateGroup(g.id, { name: 'B' });
    const b = (await getGroup(g.id))!;
    expect(b.updatedAt).toBeGreaterThan(a.updatedAt);
    expect((await listGroups()).length).toBe(1);
  });
});

describe('deleteGroup', () => {
  it('soft-deletes the group and every record in it, leaving other groups alone', async () => {
    const g = await repo.createGroup(G);
    const other = await repo.createGroup({ ...G, name: 'Other' });
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const keep = await repo.addMember(other.id, { name: 'K' }, 'now');
    await repo.saveExpense(exp(g.id, a.id, [a.id, b.id]));
    await repo.addSettlement({ groupId: g.id, fromId: b.id, toId: a.id, amountMinor: 1500, occurredAt: Date.now() });
    const before = (await getGroup(g.id))!;

    await repo.deleteGroup(g.id);

    const after = (await getGroup(g.id))!;
    expect(after.deleted).toBe(true);
    expect(after.rev).toBeGreaterThan(before.rev); // newer, so the delete wins when synced
    expect((await listGroups()).map((x) => x.id)).toEqual([other.id]);
    expect(await listMembers(g.id)).toEqual([]);
    expect(await listExpenses(g.id)).toEqual([]);
    expect(await listSettlements(g.id)).toEqual([]);
    expect((await listMembers(g.id, { includeDeleted: true })).every((m) => m.deleted)).toBe(true);
    expect((await listMembers(other.id)).map((m) => m.id)).toEqual([keep.id]);
  });
});

describe('restoreGroup', () => {
  it('brings back the group and what was deleted with it, but not what was deleted on its own earlier', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const kept = await repo.saveExpense(exp(g.id, a.id, [a.id, b.id]));
    const old = await repo.saveExpense(exp(g.id, b.id, [a.id, b.id]));
    await repo.deleteExpense(old.id);
    // The single expense was deleted two minutes before the trip.
    const o = (await db.expenses.get(old.id))!;
    await db.expenses.put({ ...o, updatedAt: o.updatedAt - 120_000 });
    await repo.deleteGroup(g.id);
    const deleted = (await getGroup(g.id))!;

    await repo.restoreGroup(g.id);

    const back = (await getGroup(g.id))!;
    expect(back.deleted).toBe(false);
    expect(back.rev).toBeGreaterThan(deleted.rev); // newer than the delete, so it wins on other devices
    expect((await listMembers(g.id)).map((m) => m.id)).toEqual([a.id, b.id]);
    expect((await listExpenses(g.id)).map((e) => e.id)).toEqual([kept.id]);
  });

  it('importing a backup brings its trips back, whether deleted here later or already deleted in the file', async () => {
    const g = await repo.createGroup(G);
    const m = await repo.addMember(g.id, { name: 'A' }, 'now');
    await repo.saveExpense(exp(g.id, m.id, [m.id]));
    const before = await repo.exportSnapshot(); // the trip, alive
    await repo.deleteGroup(g.id);
    const afterDelete = await repo.exportSnapshot(); // the trip, deleted (like hesba-deleted.json)
    const other = await repo.createGroup({ ...G, name: 'Other' });

    expect((await repo.importBackup(before)).map((x) => x.id)).toEqual([g.id]);
    expect((await listGroups()).map((x) => x.id).sort()).toEqual([g.id, other.id].sort());
    expect(await listExpenses(g.id)).toHaveLength(1);

    await repo.deleteGroup(g.id);
    expect((await repo.importBackup(afterDelete)).map((x) => x.id)).toEqual([g.id]);
    expect(await listMembers(g.id)).toHaveLength(1);
    // Nothing deleted in the file: a plain merge, nothing to report.
    expect(await repo.importBackup(afterDelete)).toEqual([]);
  });

  it('does nothing to a trip that is not deleted', async () => {
    const g = await repo.createGroup(G);
    await repo.restoreGroup(g.id);
    expect((await getGroup(g.id))!.rev).toBe(1);
  });
});

describe('members', () => {
  it('assigns joinOrder and normalizes phone', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A', phone: '5555 1234' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B', phone: '  ' }, 'now');
    expect([a.joinOrder, b.joinOrder]).toEqual([0, 1]);
    expect(a.phone).toBe('+96555551234');
    expect(b.phone).toBeUndefined();
  });
  it("'fromStart' joins forAll expenses and is present from the start (joinedAt 0)", async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const e1 = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    const e2 = await repo.saveExpense(exp(g.id, a.id, [a.id], { forAll: false }));
    expect(await previewJoinFromStart(g.id)).toBe(1);
    const b = await repo.addMember(g.id, { name: 'B' }, 'fromStart');
    expect(b.joinedAt).toBe(0);
    const es = await listExpenses(g.id);
    const r1 = es.find((x) => x.id === e1.id)!;
    const r2 = es.find((x) => x.id === e2.id)!;
    expect(r1.participantIds).toContain(b.id);
    expect(r1.rev).toBe(2);
    expect(r2.participantIds).not.toContain(b.id);
  });
  it('a member added before any expense exists is present from the start (back-dated expenses include them)', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    expect([a.joinedAt, b.joinedAt]).toEqual([0, 0]);
    const yesterday = Date.now() - 86_400_000;
    expect(defaultParticipants(await listMembers(g.id), yesterday)).toEqual([a.id, b.id]);
  });
  it("'now' after an expense exists (even a deleted one) keeps the current time", async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const e = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    await repo.deleteExpense(e.id);
    const before = Date.now();
    const c = await repo.addMember(g.id, { name: 'C' }, 'now');
    expect(c.joinedAt).toBeGreaterThanOrEqual(before);
  });
  it('updateMember renames, normalizes phone and clears it when blank', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    await repo.updateMember(a.id, { name: 'AA', phone: '٥٥٥٥ ١٢٣٤' });
    let m = (await listMembers(g.id))[0];
    expect([m.name, m.phone, m.rev]).toEqual(['AA', '+96555551234', 2]);
    await repo.updateMember(a.id, { name: 'AA', phone: ' ' });
    m = (await db.members.get(a.id))!;
    expect('phone' in m).toBe(false);
    expect(m.rev).toBe(3);
  });
  it('leave and rejoin removes leftAt', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    await repo.leaveMember(a.id, 12345);
    expect((await listMembers(g.id))[0].leftAt).toBe(12345);
    await repo.rejoinMember(a.id);
    const raw = (await db.members.get(a.id))!;
    expect('leftAt' in raw).toBe(false);
    expect(raw.rev).toBe(3);
    expect(raw.updatedAt).toBeGreaterThan(a.updatedAt);
  });
  it('deleteMember throws when referenced, soft-deletes otherwise', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const c = await repo.addMember(g.id, { name: 'C' }, 'now');
    const e = await repo.saveExpense(exp(g.id, a.id, [a.id, b.id]));
    await expect(repo.deleteMember(a.id)).rejects.toMatchObject({ code: 'MEMBER_HAS_RECORDS' });
    await repo.deleteExpense(e.id);
    await expect(repo.deleteMember(b.id)).rejects.toBeInstanceOf(RepoError);
    await repo.deleteMember(c.id);
    expect((await db.members.get(c.id))!.deleted).toBe(true);
    expect((await listMembers(g.id)).map((m) => m.id)).not.toContain(c.id);
    expect((await listMembers(g.id, { includeDeleted: true })).map((m) => m.id)).toContain(c.id);
  });
});

describe('currency lock', () => {
  it('is locked by a soft-deleted expense, matching updateGroup', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    expect(await isCurrencyLocked(g.id)).toBe(false);
    const e = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    await repo.deleteExpense(e.id);
    expect(await isCurrencyLocked(g.id)).toBe(true);
    await expect(repo.updateGroup(g.id, { currency: 'USD' })).rejects.toMatchObject({ code: 'CURRENCY_LOCKED' });
  });
});

describe('expenses', () => {
  it('seq increments, edit keeps seq, delete/restore round trip', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const e0 = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    const e1 = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    expect([e0.seq, e1.seq]).toEqual([0, 1]);
    await repo.deleteExpense(e1.id);
    const e2 = await repo.saveExpense(exp(g.id, a.id, [a.id]));
    expect(e2.seq).toBe(2);
    const edited = await repo.saveExpense({ ...exp(g.id, a.id, [a.id]), id: e0.id, amountMinor: 500 });
    expect(edited.seq).toBe(0);
    expect(edited.rev).toBe(2);
    expect(edited.amountMinor).toBe(500);
    expect((await listExpenses(g.id)).map((x) => x.id)).not.toContain(e1.id);
    await repo.restoreExpense(e1.id);
    const back = (await listExpenses(g.id)).find((x) => x.id === e1.id)!;
    expect(back.deleted).toBe(false);
    expect(back.rev).toBe(3);
  });
  it('validates input', async () => {
    const g = await repo.createGroup(G);
    const g2 = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const o = await repo.addMember(g2.id, { name: 'O' }, 'now');
    const bad = [
      exp(g.id, a.id, [a.id], { amountMinor: 0 }),
      exp(g.id, a.id, [a.id], { amountMinor: 1.5 }),
      exp(g.id, a.id, []),
      exp(g.id, o.id, [a.id]),
      exp(g.id, a.id, [o.id]),
    ];
    for (const b of bad) await expect(repo.saveExpense(b)).rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
  });
  it('editing an expense keeps a participant/payer deleted since (synced delete), but never adds a deleted member', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const c = await repo.addMember(g.id, { name: 'C' }, 'now');
    const e = await repo.saveExpense(exp(g.id, b.id, [a.id, b.id], { amountMinor: 1001 }));
    // Another device deleted B and C (a synced tombstone); this device still has the expense.
    await db.members.update(b.id, { deleted: true });
    await db.members.update(c.id, { deleted: true });

    const edited = await repo.saveExpense({ ...exp(g.id, b.id, [a.id, b.id], { amountMinor: 1001 }), id: e.id, description: 'renamed' });
    expect(edited.description).toBe('renamed');
    expect(edited.payerId).toBe(b.id);
    expect(edited.participantIds).toEqual([a.id, b.id]);
    expect(edited.seq).toBe(e.seq);

    // Adding a deleted member who was not on the expense is refused, on edit and on a new expense.
    await expect(repo.saveExpense({ ...exp(g.id, b.id, [a.id, b.id, c.id]), id: e.id }))
      .rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
    await expect(repo.saveExpense({ ...exp(g.id, c.id, [a.id]), id: e.id })).rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
    await expect(repo.saveExpense(exp(g.id, a.id, [a.id, b.id]))).rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
    await expect(repo.saveExpense(exp(g.id, b.id, [a.id]))).rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
  });
});

describe('expenses: per-role deleted checks', () => {
  it('a deleted payer-only member cannot be newly a participant, and a deleted participant-only cannot be newly payer', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const p = await repo.addMember(g.id, { name: 'P' }, 'now');
    const q = await repo.addMember(g.id, { name: 'Q' }, 'now');
    const e = await repo.saveExpense(exp(g.id, p.id, [a.id, q.id]));
    await db.members.update(p.id, { deleted: true });
    await db.members.update(q.id, { deleted: true });
    // Unchanged roles still pass.
    await expect(repo.saveExpense({ ...exp(g.id, p.id, [a.id, q.id]), id: e.id })).resolves.toBeTruthy();
    // Payer-only P newly a participant: refused.
    await expect(repo.saveExpense({ ...exp(g.id, p.id, [a.id, q.id, p.id]), id: e.id }))
      .rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
    // Participant-only Q newly the payer: refused.
    await expect(repo.saveExpense({ ...exp(g.id, q.id, [a.id, q.id]), id: e.id }))
      .rejects.toMatchObject({ code: 'INVALID_EXPENSE' });
  });
});

describe('settlements', () => {
  it('adds and soft-deletes', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const s = await repo.addSettlement({ groupId: g.id, fromId: a.id, toId: b.id, amountMinor: 100, occurredAt: 1 });
    expect(s.rev).toBe(1);
    expect(await listSettlements(g.id)).toHaveLength(1);
    await repo.deleteSettlement(s.id);
    expect(await listSettlements(g.id)).toHaveLength(0);
    expect(await listSettlements(g.id, { includeDeleted: true })).toHaveLength(1);
  });
});

describe('snapshot', () => {
  it('export then import into an empty db returns same data', async () => {
    const g = await repo.createGroup(G);
    const a = await repo.addMember(g.id, { name: 'A' }, 'now');
    const b = await repo.addMember(g.id, { name: 'B' }, 'now');
    const e = await repo.saveExpense(exp(g.id, a.id, [a.id, b.id]));
    await repo.deleteExpense(e.id);
    await repo.addSettlement({ groupId: g.id, fromId: a.id, toId: b.id, amountMinor: 5, occurredAt: 2 });
    const snap = await repo.exportSnapshot();
    expect(snap.schema).toBe(1);
    expect(snap.expenses[0].deleted).toBe(true);
    await db.delete();
    await db.open();
    await repo.importSnapshot(snap);
    const again = await repo.exportSnapshot();
    expect({ ...again, exportedAt: 0 }).toEqual({ ...snap, exportedAt: 0 });
  });
  it('import fires hesba:changed only if something changed', async () => {
    const g = await repo.createGroup(G);
    const snap = await repo.exportSnapshot();
    let n = 0;
    const h = () => n++;
    changeBus.addEventListener('hesba:changed', h);
    await repo.importSnapshot(snap);
    expect(n).toBe(0);
    await repo.importSnapshot({ ...snap, groups: [{ ...g, name: 'Newer', rev: 5, updatedAt: g.updatedAt + 10 }] });
    expect(n).toBe(1);
    changeBus.removeEventListener('hesba:changed', h);
  });
});

describe('events and settings', () => {
  it('writes emit hesba:changed; settings do not', async () => {
    let n = 0;
    const h = () => n++;
    changeBus.addEventListener('hesba:changed', h);
    await repo.createGroup(G);
    expect(n).toBe(1);
    await setSetting('theme', 'dark');
    expect(await getSetting<string>('theme')).toBe('dark');
    expect(n).toBe(1);
    changeBus.removeEventListener('hesba:changed', h);
  });
  it('deviceId is stable', async () => {
    const d = await getDeviceId();
    expect(d).toMatch(/[0-9a-f-]{36}/);
    expect(await getDeviceId()).toBe(d);
  });
});
