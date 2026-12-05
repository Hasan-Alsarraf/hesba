import { describe, expect, test } from 'vitest';
import fc from 'fast-check';
import { splitExpense } from '../../src/core/split';

const ids = ['a', 'b', 'c'];
const split = (amountMinor: number, seq: number, participantIds: string[], order = ids) =>
  Object.fromEntries(splitExpense({ amountMinor, seq, participantIds }, order));

describe('splitExpense', () => {
  test('even split', () => {
    const r = splitExpense({ amountMinor: 120000, seq: 0, participantIds: ['a', 'b', 'c', 'd'] }, ['a', 'b', 'c', 'd']);
    expect([...r.values()]).toEqual([30000, 30000, 30000, 30000]);
  });

  test('remainder rotates by seq', () => {
    expect(split(100, 0, ids)).toEqual({ a: 34, b: 33, c: 33 });
    expect(split(100, 1, ids)).toEqual({ a: 33, b: 34, c: 33 });
    expect(split(100, 2, ids)).toEqual({ a: 33, b: 33, c: 34 });
    expect(split(100, 3, ids)).toEqual({ a: 34, b: 33, c: 33 });
  });

  test('remainder 2 of 3 with seq=2 → c and a get +1', () => {
    expect(split(101, 2, ids)).toEqual({ a: 34, b: 33, c: 34 });
  });

  test('order follows memberOrder, not participantIds order', () => {
    const r = splitExpense({ amountMinor: 100, seq: 0, participantIds: ['c', 'a', 'b'] }, ids);
    expect([...r.keys()]).toEqual(['a', 'b', 'c']);
    expect(Object.fromEntries(r)).toEqual({ a: 34, b: 33, c: 33 });
  });

  test('subset of members keeps memberOrder and ignores non-participants', () => {
    const r = splitExpense({ amountMinor: 11, seq: 0, participantIds: ['c', 'a'] }, ids);
    expect([...r.keys()]).toEqual(['a', 'c']);
    expect(Object.fromEntries(r)).toEqual({ a: 6, c: 5 });
  });

  test('property: shares sum to amount and differ by at most 1', () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 10_000_000 }), fc.integer({ min: 1, max: 30 }), fc.nat(), (A, n, seq) => {
      const mids = Array.from({ length: n }, (_, i) => 'm' + i);
      const s = [...splitExpense({ amountMinor: A, seq, participantIds: mids }, mids).values()];
      return s.reduce((x, y) => x + y, 0) === A && Math.max(...s) - Math.min(...s) <= 1;
    }));
  });

  test('throws on empty participants', () => {
    expect(() => splitExpense({ amountMinor: 100, seq: 0, participantIds: [] }, ids)).toThrow();
  });

  test('throws on participant not in memberOrder', () => {
    expect(() => splitExpense({ amountMinor: 100, seq: 0, participantIds: ['a', 'z'] }, ids)).toThrow();
  });

  test('throws on duplicate participantIds', () => {
    expect(() => splitExpense({ amountMinor: 100, seq: 0, participantIds: ['a', 'a'] }, ids)).toThrow();
  });

  test('throws on non-positive or non-safe-integer amount', () => {
    for (const amountMinor of [0, -5, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
      expect(() => splitExpense({ amountMinor, seq: 0, participantIds: ['a'] }, ids)).toThrow();
    }
  });
});
