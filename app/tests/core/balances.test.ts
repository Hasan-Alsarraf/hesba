import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { computeBalances } from '../../src/core/balances';
import type { Expense, Member, Settlement } from '../../src/core/types';

const base = { updatedAt: 0, rev: 1, deleted: false };
const member = (id: string, name: string, joinOrder: number, extra: Partial<Member> = {}): Member => ({
  ...base, id, groupId: 'g', name, joinOrder, joinedAt: 0, ...extra,
});
const expense = (seq: number, payerId: string, amountMinor: number, participantIds: string[], extra: Partial<Expense> = {}): Expense => ({
  ...base, id: `e${seq}`, groupId: 'g', seq, payerId, amountMinor, description: '', category: 'other', occurredAt: 0,
  forAll: false, participantIds, ...extra,
});
const settlement = (id: string, fromId: string, toId: string, amountMinor: number, extra: Partial<Settlement> = {}): Settlement => ({
  ...base, id, groupId: 'g', fromId, toId, amountMinor, occurredAt: 0, ...extra,
});

// Sample trip from the mockup. Join order: حسن, أحمد, علي, محمد.
const members = [member('hasan', 'حسن', 0), member('ahmad', 'أحمد', 1), member('ali', 'علي', 2), member('mohammad', 'محمد', 3)];
const all = ['hasan', 'ahmad', 'ali', 'mohammad'];
const trip = (): Expense[] => [
  expense(0, 'hasan', 120000, all, { forAll: true }),
  expense(1, 'ahmad', 48500, all, { forAll: true }),
  expense(2, 'ali', 15000, ['hasan', 'ahmad', 'ali']),
  expense(3, 'mohammad', 22000, all, { forAll: true }),
];
const netOf = (bs: ReturnType<typeof computeBalances>) => Object.fromEntries(bs.map((b) => [b.memberId, b.net]));

describe('computeBalances', () => {
  test('sample trip from mockup', () => {
    const bs = computeBalances(members, trip(), []);
    expect(bs.map((b) => b.memberId)).toEqual(all);
    expect(bs.map((b) => b.share)).toEqual([52625, 52625, 52625, 47625]);
    expect(bs.map((b) => b.paid)).toEqual([120000, 48500, 15000, 22000]);
    expect(bs.map((b) => b.net)).toEqual([67375, -4125, -37625, -25625]);
    expect(bs.reduce((s, b) => s + b.net, 0)).toBe(0);
  });

  test('net sums to zero (property, random groups/expenses/settlements)', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 6 }).chain((n) =>
          fc.record({
            n: fc.constant(n),
            expenses: fc.array(
              fc.record({
                payer: fc.integer({ min: 0, max: n - 1 }),
                amount: fc.integer({ min: 1, max: 10_000_000 }),
                parts: fc.subarray(Array.from({ length: n }, (_, i) => i), { minLength: 1 }),
                deleted: fc.boolean(),
              }),
              { maxLength: 15 },
            ),
            settlements: fc.array(
              fc.record({
                from: fc.integer({ min: 0, max: n - 1 }),
                to: fc.integer({ min: 0, max: n - 1 }),
                amount: fc.integer({ min: 1, max: 10_000_000 }),
                deleted: fc.boolean(),
              }),
              { maxLength: 10 },
            ),
          }),
        ),
        ({ n, expenses, settlements }) => {
          const ms = Array.from({ length: n }, (_, i) => member(`m${i}`, `M${i}`, i));
          const es = expenses.map((e, i) => expense(i, `m${e.payer}`, e.amount, e.parts.map((p) => `m${p}`), { deleted: e.deleted }));
          const ss = settlements.map((s, i) => settlement(`s${i}`, `m${s.from}`, `m${s.to}`, s.amount, { deleted: s.deleted }));
          const bs = computeBalances(ms, es, ss);
          expect(bs).toHaveLength(n);
          expect(bs.reduce((sum, b) => sum + b.net, 0)).toBe(0);
        },
      ),
    );
  });

  test('deleted expenses ignored', () => {
    const es = trip();
    es.push(expense(4, 'hasan', 99999, all, { deleted: true }));
    expect(computeBalances(members, es, []).map((b) => b.net)).toEqual([67375, -4125, -37625, -25625]);
    const ss = [settlement('s1', 'ali', 'hasan', 37625, { deleted: true })];
    expect(computeBalances(members, trip(), ss).map((b) => b.net)).toEqual([67375, -4125, -37625, -25625]);
  });

  test('settlement moves net toward zero', () => {
    const bs = computeBalances(members, trip(), [settlement('s1', 'ali', 'hasan', 37625)]);
    expect(netOf(bs)).toEqual({ hasan: 29750, ahmad: -4125, ali: 0, mohammad: -25625 });
    expect(bs.find((b) => b.memberId === 'ali')).toMatchObject({ sent: 37625, received: 0 });
    expect(bs.find((b) => b.memberId === 'hasan')).toMatchObject({ sent: 0, received: 37625 });
  });

  test('editing old expense after settlement keeps settlement effect', async () => {
    const { suggestTransfers } = await import('../../src/core/settle');
    const ss = [settlement('s1', 'ali', 'hasan', 37625)];
    const before = computeBalances(members, trip(), ss);

    const edited = trip();
    edited[1] = { ...edited[1], amountMinor: 60500, rev: 2 }; // ahmad's old expense 48500 -> 60500
    const after = computeBalances(members, edited, ss);

    // settlement still counts
    expect(after.find((b) => b.memberId === 'ali')).toMatchObject({ sent: 37625, received: 0 });
    expect(after.find((b) => b.memberId === 'hasan')).toMatchObject({ received: 37625 });
    expect(after.reduce((s, b) => s + b.net, 0)).toBe(0);
    // each share rose by 3000, ahmad paid 12000 more
    expect(after.map((b) => b.net)).toEqual(before.map((b, i) => b.net + (i === 1 ? 9000 : -3000)));

    // fully settle the original trip, then edit: suggestions cover only the difference
    const settled = suggestTransfers(computeBalances(members, trip(), []), all).map((t, i) =>
      settlement(`x${i}`, t.fromId, t.toId, t.amountMinor));
    expect(computeBalances(members, trip(), settled).every((b) => b.net === 0)).toBe(true);
    const diff = suggestTransfers(computeBalances(members, edited, settled), all);
    expect(diff).toEqual([
      { fromId: 'hasan', toId: 'ahmad', amountMinor: 3000 },
      { fromId: 'ali', toId: 'ahmad', amountMinor: 3000 },
      { fromId: 'mohammad', toId: 'ahmad', amountMinor: 3000 },
    ]);
  });

  test('member who left keeps balance but is not in new default participants', () => {
    const ms = [...members.slice(0, 3), member('mohammad', 'محمد', 3, { leftAt: 5 })];
    const es = [...trip(), expense(4, 'hasan', 9000, ['hasan', 'ahmad', 'ali'])];
    const bs = computeBalances(ms, es, []);
    expect(bs.map((b) => b.memberId)).toEqual(all);
    expect(bs[3].net).toBe(-25625);
  });

  test('deleted members are not returned; single member has zero net', () => {
    const ms = [...members.slice(0, 1), member('gone', 'x', 1, { deleted: true })];
    const bs = computeBalances(ms, [expense(0, 'hasan', 500, ['hasan'])], []);
    expect(bs).toEqual([{ memberId: 'hasan', paid: 500, share: 500, sent: 0, received: 0, net: 0 }]);
  });

  test('deleted member with activity is returned so nets still sum to zero', () => {
    const ms = [member('hasan', 'حسن', 0), member('gone', 'x', 1, { deleted: true })];
    const bs = computeBalances(ms, [expense(0, 'hasan', 1000, ['hasan', 'gone'])], []);
    expect(bs.map((b) => b.memberId)).toEqual(['hasan', 'gone']);
    expect(bs[1]).toEqual({ memberId: 'gone', paid: 0, share: 500, sent: 0, received: 0, net: -500 });
    expect(bs.reduce((s, b) => s + b.net, 0)).toBe(0);
  });
});
