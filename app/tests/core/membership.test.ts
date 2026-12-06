import { describe, it, expect } from 'vitest';
import { activeMembers, defaultParticipants, joinFromStartImpact, canHardDelete } from '../../src/core/membership';
import type { Member, Expense, Settlement } from '../../src/core/types';

const m = (id: string, joinOrder: number, joinedAt: number, leftAt?: number, deleted = false): Member => ({
  id, groupId: 'g', name: id, joinOrder, joinedAt, leftAt, updatedAt: 0, rev: 1, deleted,
});
const e = (id: string, o: Partial<Expense> = {}): Expense => ({
  id, groupId: 'g', seq: 1, payerId: 'a', amountMinor: 1000, description: '', category: 'other',
  occurredAt: 0, forAll: true, participantIds: ['a', 'b'], updatedAt: 5, rev: 2, deleted: false, ...o,
});
const s = (o: Partial<Settlement> = {}): Settlement => ({
  id: 's1', groupId: 'g', fromId: 'a', toId: 'b', amountMinor: 1, occurredAt: 0, updatedAt: 0, rev: 1, deleted: false, ...o,
});

describe('activeMembers / defaultParticipants', () => {
  const members = [m('c', 3, 0), m('a', 1, 0), m('b', 2, 0, 100), m('d', 4, 0, undefined, true), m('f', 5, 200)];
  it('member who left is excluded after leftAt but included before', () => {
    expect(defaultParticipants(members, 99)).toEqual(['a', 'b', 'c']);
    expect(defaultParticipants(members, 100)).toEqual(['a', 'c']);
    expect(defaultParticipants(members, 500)).toEqual(['a', 'c', 'f']);
  });
  it('sorted by joinOrder, excludes deleted and not-yet-joined', () => {
    expect(activeMembers(members, 50).map((x) => x.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('joinFromStartImpact', () => {
  const list = [e('1'), e('2', { forAll: false }), e('3', { deleted: true }), e('4', { participantIds: ['a', 'n'] })];
  it('only touches forAll, non-deleted, not-yet-containing expenses', () => {
    const r = joinFromStartImpact(list, 'n', 1234);
    expect(r.affected.map((x) => x.id)).toEqual(['1']);
    expect(r.updated).toHaveLength(1);
    expect(r.updated[0]).toMatchObject({ id: '1', participantIds: ['a', 'b', 'n'], rev: 3, updatedAt: 1234 });
  });
  it('does not mutate inputs and defaults now to Date.now()', () => {
    const before = JSON.stringify(list);
    const t = Date.now();
    const r = joinFromStartImpact(list, 'n');
    expect(JSON.stringify(list)).toBe(before);
    expect(r.updated[0].updatedAt).toBeGreaterThanOrEqual(t);
    expect(r.affected[0]).toBe(list[0]);
  });
});

describe('canHardDelete', () => {
  it('true when unreferenced', () => {
    expect(canHardDelete('z', [e('1')], [s()])).toBe(true);
  });
  it('false for payer, participant, settlement party', () => {
    expect(canHardDelete('a', [e('1')], [])).toBe(false);
    expect(canHardDelete('b', [e('1', { payerId: 'x', participantIds: ['b'] })], [])).toBe(false);
    expect(canHardDelete('b', [], [s()])).toBe(false);
    expect(canHardDelete('a', [], [s()])).toBe(false);
  });
  it('soft-deleted records still count (restorable)', () => {
    expect(canHardDelete('a', [e('1', { deleted: true })], [])).toBe(false);
    expect(canHardDelete('b', [], [s({ deleted: true })])).toBe(false);
  });
});
