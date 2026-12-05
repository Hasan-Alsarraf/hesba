import type { MemberBalance } from './balances';
import type { Id } from './types';

export interface Transfer { fromId: Id; toId: Id; amountMinor: number }

/**
 * Greedy settle-up: repeatedly match the largest creditor with the largest debtor
 * and transfer min(credit, debt). Ties are broken by index in memberOrder.
 * Members with net 0 are skipped. Produces at most (non-zero members - 1) transfers.
 */
export function suggestTransfers(balances: MemberBalance[], memberOrder: Id[]): Transfer[] {
  const idx = new Map<Id, number>();
  memberOrder.forEach((id, i) => idx.set(id, i));
  const pos = (id: Id): number => idx.get(id) ?? Number.MAX_SAFE_INTEGER;

  const creditors = balances.filter((b) => b.net > 0).map((b) => ({ id: b.memberId, left: b.net }));
  const debtors = balances.filter((b) => b.net < 0).map((b) => ({ id: b.memberId, left: -b.net }));
  const pick = (list: { id: Id; left: number }[]) =>
    list.reduce((best, x) => (x.left > best.left || (x.left === best.left && pos(x.id) < pos(best.id)) ? x : best));

  const out: Transfer[] = [];
  while (creditors.length > 0 && debtors.length > 0) {
    const c = pick(creditors);
    const d = pick(debtors);
    const amount = Math.min(c.left, d.left);
    out.push({ fromId: d.id, toId: c.id, amountMinor: amount });
    c.left -= amount;
    d.left -= amount;
    if (c.left === 0) creditors.splice(creditors.indexOf(c), 1);
    if (d.left === 0) debtors.splice(debtors.indexOf(d), 1);
  }
  return out;
}
