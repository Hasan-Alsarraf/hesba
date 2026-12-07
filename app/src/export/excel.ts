import ExcelJS from 'exceljs';
import { currencyDecimals } from '../core/money';
import type { Category, Expense, Group, Member, Settlement } from '../core/types';
import { deriveFinance } from '../ui/balances/finance';

type Lang = 'ar' | 'en';

const L = {
  ar: {
    expenses: 'المصاريف', balances: 'الأرصدة', settlement: 'التسوية', members: 'الأفراد',
    date: 'التاريخ', description: 'الوصف', category: 'التصنيف', payer: 'الدافع', amount: 'المبلغ',
    participants: 'المشاركون', forAll: 'للجميع', yes: 'نعم', no: 'لا', total: 'الإجمالي',
    member: 'الفرد', paid: 'دفع', share: 'نصيبه', sent: 'حوّل', received: 'استلم', net: 'الصافي',
    suggested: 'التحويلات المطلوبة للتسوية', completed: 'تحويلات تمت', from: 'من', to: 'إلى', note: 'ملاحظة',
    name: 'الاسم', phone: 'الهاتف', joined: 'تاريخ الانضمام', left: 'تاريخ المغادرة', deleted: 'محذوف',
    categories: { food: 'الطعام', lodging: 'السكن', transport: 'المواصلات', fuel: 'الوقود', groceries: 'التموين', activities: 'الأنشطة', other: 'أخرى' } as Record<Category, string>,
  },
  en: {
    expenses: 'Expenses', balances: 'Balances', settlement: 'Settlement', members: 'Members',
    date: 'Date', description: 'Description', category: 'Category', payer: 'Payer', amount: 'Amount',
    participants: 'Participants', forAll: 'For all', yes: 'Yes', no: 'No', total: 'Total',
    member: 'Member', paid: 'Paid', share: 'Share', sent: 'Sent', received: 'Received', net: 'Net',
    suggested: 'Transfers to settle up', completed: 'Completed settlements', from: 'From', to: 'To', note: 'Note',
    name: 'Name', phone: 'Phone', joined: 'Joined', left: 'Left', deleted: 'deleted',
    categories: { food: 'Food', lodging: 'Lodging', transport: 'Transport', fuel: 'Fuel', groceries: 'Groceries', activities: 'Activities', other: 'Other' } as Record<Category, string>,
  },
} as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` in local time. */
export function isoDate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** `Hesba-<group name>-<YYYY-MM-DD>.xlsx` with characters invalid in file names replaced. */
export function workbookFileName(groupName: string, date: Date): string {
  const safe = groupName.replace(/[\\/:*?"<>|]/g, '-').trim() || 'group';
  return `Hesba-${safe}-${isoDate(date)}.xlsx`;
}

/** A Date whose UTC fields equal the local wall-clock fields (Excel stores dates without a zone). */
const wallClock = (ms: number): Date => {
  const d = new Date(ms);
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()));
};
const DATE_FMT = 'yyyy-mm-dd hh:mm';

export async function buildWorkbook(
  group: Group, members: Member[], expenses: Expense[], settlements: Settlement[], lang: Lang,
): Promise<Blob> {
  const l = L[lang];
  const dec = currencyDecimals(group.currency);
  const numFmt = dec === 0 ? '0' : `0.${'0'.repeat(dec)}`;
  const major = (minor: number) => minor / 10 ** dec;

  const liveExpenses = expenses.filter((e) => !e.deleted);
  const liveSettlements = settlements.filter((s) => !s.deleted);
  const liveMembers = members.filter((m) => !m.deleted);
  const finance = deriveFinance(members, liveExpenses, liveSettlements);
  const nameOf = (id: string) => {
    const n = finance.names.get(id) ?? '';
    return finance.deletedIds.has(id) ? `${n} (${l.deleted})` : n;
  };

  const wb = new ExcelJS.Workbook();
  wb.creator = 'Hesba';
  const rtl = lang === 'ar';
  const sheet = (name: string) => {
    const ws = wb.addWorksheet(name, { views: [{ rightToLeft: rtl, state: 'frozen', ySplit: 1 }] });
    return ws;
  };
  const boldRow = (ws: ExcelJS.Worksheet, n: number) => {
    ws.getRow(n).font = { bold: true };
    ws.getRow(n).alignment = { vertical: 'middle', horizontal: rtl ? 'right' : 'left' };
  };
  const widths = (ws: ExcelJS.Worksheet, w: number[]) => w.forEach((x, i) => { ws.getColumn(i + 1).width = x; });
  const moneyCols = (ws: ExcelJS.Worksheet, cols: number[]) => cols.forEach((c) => { ws.getColumn(c).numFmt = numFmt; });

  // ---- Expenses ----
  const ex = sheet(l.expenses);
  ex.addRow([l.date, l.description, l.category, l.payer, l.amount, l.participants, l.forAll]);
  boldRow(ex, 1);
  widths(ex, [18, 28, 14, 16, 14, 40, 10]);
  for (const e of liveExpenses) {
    ex.addRow([
      wallClock(e.occurredAt), e.description, l.categories[e.category], nameOf(e.payerId), major(e.amountMinor),
      e.participantIds.map(nameOf).join(lang === 'ar' ? '، ' : ', '), e.forAll ? l.yes : l.no,
    ]);
  }
  ex.getColumn(1).numFmt = DATE_FMT;
  moneyCols(ex, [5]);
  const totalRow = ex.addRow([l.total, '', '', '', major(liveExpenses.reduce((s, e) => s + e.amountMinor, 0)), '', '']);
  totalRow.font = { bold: true };
  totalRow.getCell(5).numFmt = numFmt;

  // ---- Balances ----
  const bs = sheet(l.balances);
  bs.addRow([l.member, l.paid, l.share, l.sent, l.received, l.net]);
  boldRow(bs, 1);
  widths(bs, [22, 14, 14, 14, 14, 14]);
  for (const b of finance.balances) {
    bs.addRow([nameOf(b.memberId), major(b.paid), major(b.share), major(b.sent), major(b.received), major(b.net)]);
  }
  moneyCols(bs, [2, 3, 4, 5, 6]);
  const sum = (k: 'paid' | 'share' | 'sent' | 'received' | 'net') => major(finance.balances.reduce((s, b) => s + b[k], 0));
  const sumRow = bs.addRow([l.total, sum('paid'), sum('share'), sum('sent'), sum('received'), sum('net')]);
  sumRow.font = { bold: true };
  for (let c = 2; c <= 6; c++) sumRow.getCell(c).numFmt = numFmt;

  // ---- Settlement: suggested, then completed ----
  const st = sheet(l.settlement);
  widths(st, [22, 22, 14, 18, 30]);
  st.addRow([l.suggested]);
  boldRow(st, 1);
  st.addRow([l.from, l.to, l.amount]);
  boldRow(st, 2);
  for (const t of finance.transfers) {
    const r = st.addRow([nameOf(t.fromId), nameOf(t.toId), major(t.amountMinor)]);
    r.getCell(3).numFmt = numFmt;
  }
  st.addRow([]);
  const completedTitle = st.addRow([l.completed]);
  completedTitle.font = { bold: true };
  const completedHead = st.addRow([l.from, l.to, l.amount, l.date, l.note]);
  completedHead.font = { bold: true };
  for (const s of liveSettlements) {
    const r = st.addRow([nameOf(s.fromId), nameOf(s.toId), major(s.amountMinor), wallClock(s.occurredAt), s.note ?? '']);
    r.getCell(3).numFmt = numFmt;
    r.getCell(4).numFmt = DATE_FMT;
  }

  // ---- Members ----
  const ms = sheet(l.members);
  ms.addRow([l.name, l.phone, l.joined, l.left]);
  boldRow(ms, 1);
  widths(ms, [24, 18, 18, 18]);
  for (const m of liveMembers) {
    // joinedAt 0 means "from the start of the trip": show the group's creation date.
    ms.addRow([m.name, m.phone ?? '', wallClock(Math.max(m.joinedAt, group.createdAt)), m.leftAt === undefined ? '' : wallClock(m.leftAt)]);
  }
  ms.getColumn(3).numFmt = DATE_FMT;
  ms.getColumn(4).numFmt = DATE_FMT;
  // Phone numbers start with '+': keep them as left-to-right text.
  ms.getColumn(2).alignment = { horizontal: 'left' };

  const buf = await wb.xlsx.writeBuffer();
  return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
