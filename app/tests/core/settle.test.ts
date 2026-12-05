import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import type { MemberBalance } from '../../src/core/balances';
import { suggestTransfers } from '../../src/core/settle';

const bal = (memberId: string, net: number): MemberBalance => ({ memberId, paid: 0, share: 0, sent: 0, received: 0, net });

describe('suggestTransfers', () => {
  test('sample trip: largest creditor vs largest debtor', () => {
    const order = ['hasan', 'ahmad', 'ali', 'mohammad'];
    const bs = [bal('hasan', 67375), bal('ahmad', -4125), bal('ali', -37625), bal('mohammad', -25625)];
    expect(suggestTransfers(bs, order)).toEqual([
      { fromId: 'ali', toId: 'hasan', amountMinor: 37625 },
      { fromId: 'mohammad', toId: 'hasan', amountMinor: 25625 },
      { fromId: 'ahmad', toId: 'hasan', amountMinor: 4125 },
    ]);
  });

  test('suggestTransfers clears all balances with ≤ n-1 transfers (property)', () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -100000, max: 100000 }), { minLength: 1, maxLength: 10 }), (raw) => {
        const nets = [...raw];
        nets[0] -= nets.reduce((s, x) => s + x, 0); // force the sum to 0
        const order = nets.map((_, i) => `m${i}`);
        const ts = suggestTransfers(nets.map((n, i) => bal(order[i], n)), order);
        const left = new Map(order.map((id, i) => [id, nets[i]]));
        for (const t of ts) {
          expect(t.amountMinor).toBeGreaterThan(0);
          expect(t.fromId).not.toBe(t.toId);
          left.set(t.fromId, left.get(t.fromId)! + t.amountMinor);
          left.set(t.toId, left.get(t.toId)! - t.amountMinor);
        }
        expect([...left.values()].every((v) => v === 0)).toBe(true);
        const nonZero = nets.filter((n) => n !== 0).length;
        expect(ts.length).toBeLessThanOrEqual(Math.max(0, nonZero - 1));
      }),
    );
  });

  test('suggestTransfers deterministic on ties (joinOrder)', () => {
    const order = ['a', 'b', 'c', 'd'];
    const bs = [bal('d', -100), bal('b', 100), bal('c', -100), bal('a', 100)]; // shuffled input
    const expected = [
      { fromId: 'c', toId: 'a', amountMinor: 100 },
      { fromId: 'd', toId: 'b', amountMinor: 100 },
    ];
    expect(suggestTransfers(bs, order)).toEqual(expected);
    expect(suggestTransfers([...bs].reverse(), order)).toEqual(expected);
  });

  test('no transfers when all zero', () => {
    expect(suggestTransfers([bal('a', 0), bal('b', 0)], ['a', 'b'])).toEqual([]);
  });

  test('single member group has no transfers', () => {
    expect(suggestTransfers([bal('a', 0)], ['a'])).toEqual([]);
  });
});
