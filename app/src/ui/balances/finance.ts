import { computeBalances, type MemberBalance } from '../../core/balances';
import { suggestTransfers, type Transfer } from '../../core/settle';
import type { Expense, Id, Member, Settlement } from '../../core/types';

export interface Finance {
  balances: MemberBalance[];
  transfers: Transfer[];
  names: Map<Id, string>;
}

/** Everything the balances / settle screens and WhatsApp messages need, derived (never stored). */
export function deriveFinance(members: Member[], expenses: Expense[], settlements: Settlement[]): Finance {
  const balances = computeBalances(members, expenses, settlements);
  const order = [...members].sort((a, b) => a.joinOrder - b.joinOrder).map((m) => m.id);
  return {
    balances,
    transfers: suggestTransfers(balances, order),
    names: new Map(members.map((m) => [m.id, m.name])),
  };
}

/** Opens a wa.me link in a new tab/app. */
export function openWhatsApp(link: string): void {
  window.open(link, '_blank', 'noopener,noreferrer');
}
