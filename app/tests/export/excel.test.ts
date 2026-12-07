import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';
import type { Expense, Group, Member, Settlement } from '../../src/core/types';
import { buildWorkbook, workbookFileName } from '../../src/export/excel';

const base = { updatedAt: 1, rev: 1, deleted: false };
const group: Group = { ...base, id: 'g', name: 'رحلة الشاليه', icon: '🏖️', color: '#ff5e7a', currency: 'KWD', createdAt: 1 };
const mk = (id: string, name: string, joinOrder: number, extra: Partial<Member> = {}): Member =>
  ({ ...base, id, groupId: 'g', name, joinOrder, joinedAt: 1_700_000_000_000, ...extra });
const members = [mk('a', 'حسن Hasan', 0, { phone: '+96555551234' }), mk('b', 'أحمد', 1), mk('c', 'Ali علي', 2, { leftAt: 1_700_100_000_000 }), mk('x', 'محذوف', 3, { deleted: true })];
const ex = (id: string, seq: number, payerId: string, amountMinor: number, ids: string[], extra: Partial<Expense> = {}): Expense =>
  ({ ...base, id, groupId: 'g', seq, payerId, amountMinor, description: `مصروف ${id}`, category: 'food', occurredAt: 1_700_000_000_000, forAll: false, participantIds: ids, ...extra });
const expenses = [ex('e1', 0, 'a', 12500, ['a', 'b', 'c'], { forAll: true }), ex('e2', 1, 'b', 3333, ['a', 'b']), ex('e3', 2, 'a', 99999, ['a', 'b'], { deleted: true })];
const settlements: Settlement[] = [{ ...base, id: 's1', groupId: 'g', fromId: 'c', toId: 'a', amountMinor: 1000, occurredAt: 1_700_000_000_000, note: 'نقداً' }];

async function load(lang: 'ar' | 'en', g: Group = group) {
  const blob = await buildWorkbook(g, members, expenses, settlements, lang);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(await blob.arrayBuffer());
  return wb;
}

describe('buildWorkbook', () => {
  it('has 4 sheets, RTL for Arabic and LTR for English', async () => {
    const ar = await load('ar');
    expect(ar.worksheets.map((w) => w.name)).toEqual(['المصاريف', 'الأرصدة', 'التسوية', 'الأفراد']);
    expect(ar.worksheets[0].views[0].rightToLeft).toBe(true);
    const en = await load('en');
    expect(en.worksheets.map((w) => w.name)).toEqual(['Expenses', 'Balances', 'Settlement', 'Members']);
    expect(en.worksheets[0].views[0].rightToLeft).toBe(false);
  });

  it('writes amounts as numbers in major units with 0.000 for KWD; total equals the sum', async () => {
    const ws = (await load('ar')).worksheets[0];
    const c = ws.getRow(2).getCell(5);
    expect(c.value).toBe(12.5);
    expect(typeof c.value).toBe('number');
    expect(c.numFmt).toBe('0.000');
    expect(ws.rowCount).toBe(4); // header + 2 live expenses + total (deleted excluded)
    expect(ws.getRow(4).getCell(5).value).toBeCloseTo(15.833, 9);
    expect(ws.getRow(4).getCell(5).numFmt).toBe('0.000');
    expect(ws.getRow(2).getCell(2).value).toBe('مصروف e1');
    expect(ws.getRow(2).getCell(4).value).toBe('حسن Hasan');
  });

  it('balances net column sums to zero and excludes deleted members', async () => {
    const ws = (await load('ar')).worksheets[1];
    const nets = [2, 3, 4].map((r) => ws.getRow(r).getCell(6).value as number);
    expect(nets.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 9);
    expect(ws.getRow(5).getCell(6).value).toBe(0);
    expect(ws.rowCount).toBe(5);
  });

  it('lists suggested and completed transfers, and members without deleted ones', async () => {
    const wb = await load('en');
    const st = wb.worksheets[2];
    const texts = st.getColumn(1).values.filter(Boolean);
    expect(texts).toContain('Transfers to settle up');
    expect(texts).toContain('Completed settlements');
    expect(texts).toContain('Ali علي');
    const ms = wb.worksheets[3];
    expect(ms.rowCount).toBe(4);
    expect(ms.getRow(2).getCell(2).value).toBe('+96555551234');
  });

  it('a deleted member with activity (synced from another device) is listed with a marker and nets sum to 0', async () => {
    const withX = [...expenses, ex('e4', 3, 'a', 1000, ['a', 'x'])];
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await (await buildWorkbook(group, members, withX, settlements, 'en')).arrayBuffer());
    const bs = wb.worksheets[1];
    const names = bs.getColumn(1).values.filter(Boolean);
    expect(names).toContain('محذوف (deleted)');
    const nets = [2, 3, 4, 5].map((r) => bs.getRow(r).getCell(6).value as number);
    expect(nets.reduce((a, b) => a + b, 0)).toBeCloseTo(0, 9);
    expect(wb.worksheets[3].rowCount).toBe(4); // still not in the Members sheet
  });

  it('a member who joined from the start (joinedAt 0) shows the group creation date', async () => {
    const g = { ...group, createdAt: Date.UTC(2026, 0, 2, 12) };
    const blob = await buildWorkbook(g, [mk('a', 'A', 0, { joinedAt: 0 })], [], [], 'en');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(await blob.arrayBuffer());
    expect((wb.worksheets[3].getRow(2).getCell(3).value as Date).getUTCFullYear()).toBe(2026);
  });

  it('uses 0.00 for 2-decimal and 0 for 0-decimal currencies', async () => {
    expect((await load('en', { ...group, currency: 'USD' })).worksheets[0].getRow(2).getCell(5).numFmt).toBe('0.00');
    const jpy = (await load('en', { ...group, currency: 'JPY' })).worksheets[0].getRow(2).getCell(5);
    expect(jpy.numFmt).toBe('0');
    expect(jpy.value).toBe(12500);
  });
});

describe('workbookFileName', () => {
  it('formats the date and sanitizes invalid characters', () => {
    expect(workbookFileName('رحلة الشاليه', new Date(2026, 11, 6))).toBe('Hesba-رحلة الشاليه-2026-12-06.xlsx');
    expect(workbookFileName('a/b\\c:d*e?f"g<h>i|j', new Date(2026, 0, 5))).toBe('Hesba-a-b-c-d-e-f-g-h-i-j-2026-01-05.xlsx');
  });
});
