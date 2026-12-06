import { computeBalances, type MemberBalance } from '../../core/balances';
import { suggestTransfers, type Transfer } from '../../core/settle';
import type { Expense, Id, Member, Settlement } from '../../core/types';

export interface Finance {
  balances: MemberBalance[];
  transfers: Transfer[];
  names: Map<Id, string>;
  /** Deleted members that still appear in balances (shown with a "deleted" marker). */
  deletedIds: Set<Id>;
}

/**
 * Everything the balances / settle screens and WhatsApp messages need, derived (never stored).
 * `members` must include deleted members (listMembers(id, { includeDeleted: true })): a record
 * synced from another device may still reference one.
 */
export function deriveFinance(members: Member[], expenses: Expense[], settlements: Settlement[]): Finance {
  const balances = computeBalances(members, expenses, settlements);
  const order = [...members].sort((a, b) => a.joinOrder - b.joinOrder).map((m) => m.id);
  return {
    balances,
    transfers: suggestTransfers(balances, order),
    names: new Map(members.map((m) => [m.id, m.name])),
    deletedIds: new Set(members.filter((m) => m.deleted).map((m) => m.id)),
  };
}

/** A member's name, with the "deleted" marker for a deleted member who still has activity. */
export function memberLabel(finance: Finance, id: Id, t: (key: 'members.deletedName', o: { name: string }) => string): string {
  const name = finance.names.get(id) ?? '';
  return finance.deletedIds.has(id) ? t('members.deletedName', { name }) : name;
}

/**
 * Who can be picked as a party of a recorded transfer: every live member, then deleted members who
 * still have a non-zero balance (labeled with the "deleted" marker) so a suggested transfer that
 * involves one is visible and can be settled.
 */
export function transferParties(
  members: Member[], finance: Finance, t: (key: 'members.deletedName', o: { name: string }) => string,
): { id: Id; label: string }[] {
  const live = members.filter((m) => !m.deleted).map((m) => ({ id: m.id, label: m.name }));
  const liveIds = new Set(live.map((p) => p.id));
  const deleted = finance.balances
    .filter((b) => b.net !== 0 && finance.deletedIds.has(b.memberId) && !liveIds.has(b.memberId))
    .map((b) => ({ id: b.memberId, label: memberLabel(finance, b.memberId, t) }));
  return [...live, ...deleted];
}

/** The repo reads loadFinance needs (the app repo, or a test repo bound to another database). */
export interface FinanceSource {
  listMembers(groupId: Id, o?: { includeDeleted?: boolean }): Promise<Member[]>;
  listExpenses(groupId: Id, o?: { includeDeleted?: boolean }): Promise<Expense[]>;
  listSettlements(groupId: Id, o?: { includeDeleted?: boolean }): Promise<Settlement[]>;
}

/**
 * Loads a group's live records plus every member (deleted included) and derives its finance.
 * `members` is the live list for pickers/lists; `allMembers` feeds deriveFinance / buildWorkbook.
 */
export async function loadFinance(src: FinanceSource, groupId: Id) {
  const allMembers = await src.listMembers(groupId, { includeDeleted: true });
  const members = allMembers.filter((m) => !m.deleted);
  const expenses = await src.listExpenses(groupId);
  const settlements = await src.listSettlements(groupId);
  return { members, allMembers, expenses, settlements, finance: deriveFinance(allMembers, expenses, settlements) };
}

/** Opens a wa.me link in a new tab/app. */
export function openWhatsApp(link: string): void {
  window.open(link, '_blank', 'noopener,noreferrer');
}
