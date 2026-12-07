import type { MemberBalance } from './balances';
import { formatAmount } from './money';
import type { Transfer } from './settle';
import type { Id } from './types';

type Lang = 'ar' | 'en';

/** Small built-in templates: this is core text formatting, so it does not depend on i18next. */
const T = {
  ar: {
    hello: (name: string) => `${name}، هذا ملخص حسابك`,
    paid: (a: string) => `دفعتَ: ${a}`,
    share: (a: string) => `نصيبك: ${a}`,
    owed: (a: string) => `لك: ${a}`,
    owes: (a: string) => `عليك: ${a}`,
    settled: 'أنت متسوٍّ، حسابك صفر.',
    send: (a: string, to: string) => `حوّل ${a} إلى ${to}`,
    receive: (a: string, from: string) => `يحوّل لك ${from} مبلغ ${a}`,
    summaryTitle: 'ملخص الحساب',
    total: (a: string) => `إجمالي المصاريف: ${a}`,
    balances: 'الأرصدة:',
    transfers: 'التحويلات المطلوبة للتسوية:',
    transfer: (from: string, a: string, to: string) => `${from} ← ${to}: ${a}`,
    allSettled: 'الجميع متسوٍّ، لا تحويلات مطلوبة.',
    owedLine: (n: string, a: string) => `${n}: له ${a}`,
    owesLine: (n: string, a: string) => `${n}: عليه ${a}`,
    zeroLine: (n: string) => `${n}: متسوٍّ`,
  },
  en: {
    hello: (name: string) => `${name}, here is your summary`,
    paid: (a: string) => `You paid: ${a}`,
    share: (a: string) => `Your share: ${a}`,
    owed: (a: string) => `You are owed: ${a}`,
    owes: (a: string) => `You owe: ${a}`,
    settled: 'You are all settled: nothing owed either way.',
    send: (a: string, to: string) => `Send ${a} to ${to}`,
    receive: (a: string, from: string) => `${from} sends you ${a}`,
    summaryTitle: 'Account summary',
    total: (a: string) => `Total spent: ${a}`,
    balances: 'Balances:',
    transfers: 'Transfers to settle up:',
    transfer: (from: string, a: string, to: string) => `${from} → ${to}: ${a}`,
    allSettled: 'Everyone is settled, no transfers needed.',
    owedLine: (n: string, a: string) => `${n}: is owed ${a}`,
    owesLine: (n: string, a: string) => `${n}: owes ${a}`,
    zeroLine: (n: string) => `${n}: settled`,
  },
} as const;

const nameOf = (names: Map<Id, string>, id: Id) => names.get(id) ?? '';

/** Personal message for one member: paid, share, net and the transfers they take part in. */
export function memberMessage(
  groupName: string, b: MemberBalance, transfers: Transfer[], names: Map<Id, string>, currency: string, lang: Lang,
): string {
  const s = T[lang];
  const money = (n: number) => formatAmount(n, currency, lang);
  const lines = [`${groupName}`, s.hello(nameOf(names, b.memberId)), '', s.paid(money(b.paid)), s.share(money(b.share))];
  if (b.net === 0) {
    lines.push(s.settled);
  } else {
    lines.push(b.net > 0 ? s.owed(money(b.net)) : s.owes(money(-b.net)));
    for (const t of transfers) {
      if (t.fromId === b.memberId) lines.push(`• ${s.send(money(t.amountMinor), nameOf(names, t.toId))}`);
      else if (t.toId === b.memberId) lines.push(`• ${s.receive(money(t.amountMinor), nameOf(names, t.fromId))}`);
    }
  }
  return lines.join('\n');
}

/** Message for the whole group: total spent, each member's net and all suggested transfers. */
export function groupSummaryMessage(
  groupName: string, balances: MemberBalance[], transfers: Transfer[], names: Map<Id, string>, currency: string, lang: Lang,
): string {
  const s = T[lang];
  const money = (n: number) => formatAmount(n, currency, lang);
  const total = balances.reduce((sum, b) => sum + b.paid, 0);
  const lines = [`${groupName} — ${s.summaryTitle}`, s.total(money(total)), '', s.balances];
  for (const b of balances) {
    const n = nameOf(names, b.memberId);
    lines.push(`• ${b.net === 0 ? s.zeroLine(n) : b.net > 0 ? s.owedLine(n, money(b.net)) : s.owesLine(n, money(-b.net))}`);
  }
  lines.push('');
  if (transfers.length === 0) {
    lines.push(s.allSettled);
  } else {
    lines.push(s.transfers);
    for (const t of transfers) lines.push(`• ${s.transfer(nameOf(names, t.fromId), money(t.amountMinor), nameOf(names, t.toId))}`);
  }
  return lines.join('\n');
}

/** wa.me link; without a usable phone number WhatsApp lets the user pick the contact. */
export function waLink(phone: string | undefined, text: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
