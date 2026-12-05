import type { Expense, Id } from './types';

/**
 * Equal split of an integer amount (minor units). Participants are ordered by
 * memberOrder (join order); the remainder r = A % n is handed out one minor unit
 * each to the participants at indices (seq + k) % n, k = 0..r-1.
 * The returned Map iterates in memberOrder order.
 */
export function splitExpense(
  e: Pick<Expense, 'amountMinor' | 'seq' | 'participantIds'>,
  memberOrder: Id[],
): Map<Id, number> {
  const { amountMinor: A, seq, participantIds } = e;
  if (!Number.isSafeInteger(A) || A <= 0) throw new Error('amountMinor must be a positive safe integer');
  if (!Number.isSafeInteger(seq) || seq < 0) throw new Error('seq must be a non-negative safe integer');
  if (participantIds.length === 0) throw new Error('participantIds must not be empty');
  const wanted = new Set(participantIds);
  if (wanted.size !== participantIds.length) throw new Error('duplicate participantIds');
  const known = new Set(memberOrder);
  for (const id of wanted) if (!known.has(id)) throw new Error(`participant not in memberOrder: ${id}`);

  const ordered = memberOrder.filter((id) => wanted.has(id));
  const n = ordered.length;
  const base = Math.floor(A / n);
  const r = A % n;
  const extra = new Set<number>();
  for (let k = 0; k < r; k++) extra.add((seq + k) % n);

  const out = new Map<Id, number>();
  ordered.forEach((id, i) => out.set(id, base + (extra.has(i) ? 1 : 0)));
  return out;
}
