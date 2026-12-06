import type { Expense, Id, Member, Settlement } from './types';
import { splitExpense } from './split';

export interface MemberBalance { memberId: Id; paid: number; share: number; sent: number; received: number; net: number }

/**
 * Balances derived from expenses and settlements (never stored).
 * net = paid - share + sent - received  (positive = is owed, negative = owes).
 * Members are ordered by joinOrder; members who left keep their balances.
 * Deleted expenses/settlements are ignored. Pass deleted members too: they take part in the
 * split order so their records stay valid, and a deleted member who still has activity
 * (e.g. an expense recorded offline on another device) is returned so nets still sum to 0.
 */
export function computeBalances(members: Member[], expenses: Expense[], settlements: Settlement[]): MemberBalance[] {
  const sorted = [...members].sort((a, b) => a.joinOrder - b.joinOrder);
  const memberOrder = sorted.map((m) => m.id);
  const acc = new Map<Id, MemberBalance>();
  for (const id of memberOrder) acc.set(id, { memberId: id, paid: 0, share: 0, sent: 0, received: 0, net: 0 });
  const get = (id: Id): MemberBalance => {
    const b = acc.get(id);
    if (!b) throw new Error(`unknown member: ${id}`);
    return b;
  };

  for (const e of expenses) {
    if (e.deleted) continue;
    get(e.payerId).paid += e.amountMinor;
    for (const [id, share] of splitExpense(e, memberOrder)) get(id).share += share;
  }
  for (const s of settlements) {
    if (s.deleted) continue;
    get(s.fromId).sent += s.amountMinor;
    get(s.toId).received += s.amountMinor;
  }

  const live = new Set(sorted.filter((m) => !m.deleted).map((m) => m.id));
  const out: MemberBalance[] = [];
  for (const id of memberOrder) {
    const b = get(id);
    if (!live.has(id) && b.paid === 0 && b.share === 0 && b.sent === 0 && b.received === 0) continue;
    b.net = b.paid - b.share + b.sent - b.received;
    out.push(b);
  }
  return out;
}
