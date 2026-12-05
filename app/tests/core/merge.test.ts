import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { mergeSnapshots, type Snapshot } from '../../src/core/merge';
import type { Group, Member, Expense, Settlement } from '../../src/core/types';

const base = { updatedAt: 1, rev: 1, deleted: false };
const grp = (id: string, o: Partial<Group> = {}): Group => ({ id, name: id, icon: 'x', color: 'c', currency: 'KWD', createdAt: 0, ...base, ...o });
const mem = (id: string, o: Partial<Member> = {}): Member => ({ id, groupId: 'g', name: id, joinOrder: 1, joinedAt: 0, ...base, ...o });
const exp = (id: string, o: Partial<Expense> = {}): Expense => ({
  id, groupId: 'g', seq: 1, payerId: 'a', amountMinor: 100, description: '', category: 'other',
  occurredAt: 0, forAll: true, participantIds: ['a'], ...base, ...o,
});
const set = (id: string, o: Partial<Settlement> = {}): Settlement => ({ id, groupId: 'g', fromId: 'a', toId: 'b', amountMinor: 1, occurredAt: 0, ...base, ...o });
const snap = (o: Partial<Snapshot> = {}): Snapshot => ({ schema: 1, groups: [], members: [], expenses: [], settlements: [], exportedAt: 0, ...o });

describe('mergeSnapshots rules', () => {
  it('newer updatedAt wins', () => {
    const r = mergeSnapshots(snap({ expenses: [exp('e', { updatedAt: 5, amountMinor: 1 })] }), snap({ expenses: [exp('e', { updatedAt: 9, amountMinor: 2 })] }));
    expect(r.expenses[0].amountMinor).toBe(2);
  });
  it('higher rev wins on equal updatedAt', () => {
    const r = mergeSnapshots(snap({ expenses: [exp('e', { rev: 3, amountMinor: 1 })] }), snap({ expenses: [exp('e', { rev: 2, amountMinor: 2 })] }));
    expect(r.expenses[0].amountMinor).toBe(1);
  });
  it('equal updatedAt/rev: tie-break independent of key order', () => {
    const x = exp('e', { amountMinor: 1 });
    // same fields, reversed key insertion order
    const y = Object.fromEntries(Object.entries({ ...x, amountMinor: 2 }).reverse()) as unknown as Expense;
    const r1 = mergeSnapshots(snap({ expenses: [x] }), snap({ expenses: [y] }));
    const r2 = mergeSnapshots(snap({ expenses: [y] }), snap({ expenses: [x] }));
    expect(r1).toEqual(r2);
    expect(r1.expenses[0].amountMinor).toBe(2);
  });
  it('record deleted later on one side stays deleted (review point 3)', () => {
    const a = snap({ expenses: [exp('e', { updatedAt: 5 })] });
    const b = snap({ expenses: [exp('e', { updatedAt: 9, rev: 2, deleted: true })] });
    expect(mergeSnapshots(a, b).expenses[0].deleted).toBe(true);
    expect(mergeSnapshots(b, a).expenses[0].deleted).toBe(true);
  });
  it('newer edit on the other device is not lost', () => {
    const a = snap({ expenses: [exp('e', { updatedAt: 5, amountMinor: 1 })] });
    const b = snap({ expenses: [exp('e', { updatedAt: 9, rev: 2, amountMinor: 7 })] });
    expect(mergeSnapshots(a, b).expenses[0].amountMinor).toBe(7);
  });
  it('new records from both sides are unioned, all collections', () => {
    const a = snap({ groups: [grp('g1')], members: [mem('m1')], expenses: [exp('e1')], settlements: [set('s1')], exportedAt: 3 });
    const b = snap({ groups: [grp('g2')], members: [mem('m2')], expenses: [exp('e2')], settlements: [set('s2')], exportedAt: 8 });
    const r = mergeSnapshots(a, b);
    expect(r.groups.map(x => x.id)).toEqual(['g1', 'g2']);
    expect(r.members.map(x => x.id)).toEqual(['m1', 'm2']);
    expect(r.expenses.map(x => x.id)).toEqual(['e1', 'e2']);
    expect(r.settlements.map(x => x.id)).toEqual(['s1', 's2']);
    expect(r.exportedAt).toBe(8);
    expect(r.schema).toBe(1);
  });
  it('rejects unknown schema on either side', () => {
    const bad = { ...snap(), schema: 2 } as unknown as Snapshot;
    expect(() => mergeSnapshots(bad, snap())).toThrow(Error);
    expect(() => mergeSnapshots(snap(), bad)).toThrow(Error);
  });
  it('rejects non-array collections', () => {
    const bad = { ...snap(), expenses: {} } as unknown as Snapshot;
    expect(() => mergeSnapshots(bad, snap())).toThrow(Error);
    expect(() => mergeSnapshots(snap(), bad)).toThrow(Error);
  });
  it('does not mutate inputs', () => {
    const a = snap({ expenses: [exp('b'), exp('a')] });
    const b = snap({ expenses: [exp('a', { updatedAt: 9 })] });
    const ca = JSON.stringify(a), cb = JSON.stringify(b);
    mergeSnapshots(a, b);
    expect(JSON.stringify(a)).toBe(ca);
    expect(JSON.stringify(b)).toBe(cb);
  });
});

const ids = fc.constantFrom('a', 'b', 'c', 'd');
const baseArb = fc.record({ updatedAt: fc.integer({ min: 0, max: 3 }), rev: fc.integer({ min: 0, max: 3 }), deleted: fc.boolean() });
const groupArb = fc.tuple(ids, baseArb, fc.constantFrom('n1', 'n2')).map(([id, b, name]) => grp(id, { ...b, name }));
const memberArb = fc.tuple(ids, baseArb, fc.constantFrom('n1', 'n2')).map(([id, b, name]) => mem(id, { ...b, name }));
const expenseArb = fc.tuple(ids, baseArb, fc.integer({ min: 1, max: 3 })).map(([id, b, amountMinor]) => exp(id, { ...b, amountMinor }));
const settlementArb = fc.tuple(ids, baseArb, fc.integer({ min: 1, max: 3 })).map(([id, b, amountMinor]) => set(id, { ...b, amountMinor }));
const snapArb: fc.Arbitrary<Snapshot> = fc.record({
  schema: fc.constant(1 as const),
  groups: fc.array(groupArb, { maxLength: 5 }),
  members: fc.array(memberArb, { maxLength: 5 }),
  expenses: fc.array(expenseArb, { maxLength: 5 }),
  settlements: fc.array(settlementArb, { maxLength: 5 }),
  exportedAt: fc.integer({ min: 0, max: 5 }),
});

describe('mergeSnapshots properties', () => {
  it('commutative', () => fc.assert(fc.property(snapArb, snapArb, (a, b) => {
    expect(mergeSnapshots(a, b)).toEqual(mergeSnapshots(b, a));
  })));
  it('idempotent: merge(a,a) = normalize(a), and merge(m,m) = m', () => fc.assert(fc.property(snapArb, a => {
    const n = mergeSnapshots(a, snap({ exportedAt: a.exportedAt }));
    expect(mergeSnapshots(a, a)).toEqual(n);
    expect(mergeSnapshots(n, n)).toEqual(n);
  })));
  it('associative', () => fc.assert(fc.property(snapArb, snapArb, snapArb, (a, b, c) => {
    expect(mergeSnapshots(mergeSnapshots(a, b), c)).toEqual(mergeSnapshots(a, mergeSnapshots(b, c)));
  })));
  it('output sorted by id with unique ids', () => fc.assert(fc.property(snapArb, snapArb, (a, b) => {
    const r = mergeSnapshots(a, b);
    for (const col of [r.groups, r.members, r.expenses, r.settlements]) {
      const k = col.map(x => x.id);
      expect(k).toEqual([...new Set(k)].sort());
    }
  })));
});
