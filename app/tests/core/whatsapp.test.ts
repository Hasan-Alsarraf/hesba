import { describe, expect, test } from 'vitest';
import type { MemberBalance } from '../../src/core/balances';
import { formatAmount } from '../../src/core/money';
import type { Transfer } from '../../src/core/settle';
import { groupSummaryMessage, memberMessage, waLink } from '../../src/core/whatsapp';

const names = new Map([['h', 'حسن'], ['a', 'أحمد'], ['l', 'علي'], ['m', 'محمد']]);
const bal = (memberId: string, paid: number, share: number, net: number): MemberBalance => ({ memberId, paid, share, sent: 0, received: 0, net });
const balances = [bal('h', 205000, 137625, 67375), bal('a', 48500, 52625, -4125), bal('l', 15000, 52625, -37625), bal('m', 22000, 47625, -25625)];
const transfers: Transfer[] = [
  { fromId: 'l', toId: 'h', amountMinor: 37625 },
  { fromId: 'm', toId: 'h', amountMinor: 25625 },
  { fromId: 'a', toId: 'h', amountMinor: 4125 },
];
const f = (n: number, lang: 'ar' | 'en') => formatAmount(n, 'KWD', lang);

describe('waLink', () => {
  test('digits only, text is URL-encoded', () => {
    const link = waLink('+96555551234', 'مرحبا');
    expect(link.startsWith('https://wa.me/96555551234?text=')).toBe(true);
    expect(link).toBe(`https://wa.me/96555551234?text=${encodeURIComponent('مرحبا')}`);
  });
  test('missing or blank phone gives a number-less link', () => {
    expect(waLink(undefined, 'hi there')).toBe('https://wa.me/?text=hi%20there');
    expect(waLink('  ', 'x')).toBe('https://wa.me/?text=x');
  });
});

describe('memberMessage', () => {
  test('Arabic: debtor sees paid, share, what they owe and to whom', () => {
    const msg = memberMessage('رحلة الشاليه', balances[2], transfers, names, 'KWD', 'ar');
    expect(msg).toContain('رحلة الشاليه');
    expect(msg).toContain(f(15000, 'ar'));
    expect(msg).toContain(f(52625, 'ar'));
    expect(msg).toContain('عليك');
    expect(msg).toContain(f(37625, 'ar'));
    expect(msg).toContain('حسن');
    expect(msg).not.toContain(f(25625, 'ar'));
  });
  test('Arabic: creditor sees what is owed to them and from whom', () => {
    const msg = memberMessage('رحلة الشاليه', balances[0], transfers, names, 'KWD', 'ar');
    expect(msg).toContain('لك');
    expect(msg).toContain(f(67375, 'ar'));
    for (const n of ['علي', 'محمد', 'أحمد']) expect(msg).toContain(n);
    expect(msg).toContain(f(4125, 'ar'));
  });
  test('English wording', () => {
    const msg = memberMessage('Chalet', balances[1], transfers, names, 'KWD', 'en');
    expect(msg).toContain('Chalet');
    expect(msg).toContain('You owe');
    expect(msg).toContain(f(4125, 'en'));
    expect(msg).toContain('حسن');
  });
  test('settled member', () => {
    const msg = memberMessage('G', bal('h', 10, 10, 0), [], names, 'KWD', 'ar');
    expect(msg).toContain('متسوٍّ');
    expect(msg).not.toContain('عليك');
    expect(memberMessage('G', bal('h', 10, 10, 0), [], names, 'KWD', 'en')).toContain('settled');
  });
});

describe('groupSummaryMessage', () => {
  test('total, every member net, every transfer', () => {
    const msg = groupSummaryMessage('رحلة الشاليه', balances, transfers, names, 'KWD', 'ar');
    expect(msg).toContain('رحلة الشاليه');
    expect(msg).toContain(f(290500, 'ar'));
    for (const n of ['حسن', 'أحمد', 'علي', 'محمد']) expect(msg).toContain(n);
    for (const t of transfers) expect(msg).toContain(f(t.amountMinor, 'ar'));
    expect(msg).toContain(f(67375, 'ar'));
  });
  test('all settled', () => {
    const msg = groupSummaryMessage('G', [bal('h', 0, 0, 0)], [], names, 'KWD', 'en');
    expect(msg).toContain('settled');
  });
});
