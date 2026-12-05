import type { Expense, Id, Member, Settlement } from './types';

/** Members present at `at` (joinedAt <= at < leftAt), not deleted, ordered by joinOrder. */
export function activeMembers(members: Member[], at: number): Member[] {
  return members
    .filter((m) => !m.deleted && m.joinedAt <= at && (m.leftAt === undefined || m.leftAt > at))
    .sort((a, b) => a.joinOrder - b.joinOrder);
}

export function defaultParticipants(members: Member[], at: number): Id[] {
  return activeMembers(members, at).map((m) => m.id);
}

/** Pure: adds the new member to every live forAll expense that lacks them. */
export function joinFromStartImpact(
  expenses: Expense[],
  newMemberId: Id,
  now: number = Date.now(),
): { affected: Expense[]; updated: Expense[] } {
  const affected = expenses.filter(
    (e) => e.forAll && !e.deleted && !e.participantIds.includes(newMemberId),
  );
  const updated = affected.map((e) => ({
    ...e,
    participantIds: [...e.participantIds, newMemberId],
    rev: e.rev + 1,
    updatedAt: now,
  }));
  return { affected, updated };
}

/** Soft-deleted records count too: restoring them must not orphan a member. */
export function canHardDelete(memberId: Id, expenses: Expense[], settlements: Settlement[]): boolean {
  const inExpense = expenses.some((e) => e.payerId === memberId || e.participantIds.includes(memberId));
  const inSettlement = settlements.some((s) => s.fromId === memberId || s.toId === memberId);
  return !inExpense && !inSettlement;
}
