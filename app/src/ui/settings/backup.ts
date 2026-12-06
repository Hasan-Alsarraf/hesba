import { isValidSnapshot } from '../../data/sync';
import type { Snapshot } from '../../core/merge';

const pad = (n: number) => String(n).padStart(2, '0');

export function backupFileName(now: number): string {
  const d = new Date(now);
  return `Hesba-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

export const backupBlob = (s: Snapshot): Blob => new Blob([JSON.stringify(s)], { type: 'application/json' });

/** Parses and validates backup file text. Returns null for anything that is not a valid Hesba snapshot. */
export function parseBackup(text: string): Snapshot | null {
  try {
    const v: unknown = JSON.parse(text);
    return isValidSnapshot(v) ? v : null;
  } catch {
    return null;
  }
}

export const recordCount = (s: Snapshot): number =>
  s.groups.length + s.members.length + s.expenses.length + s.settlements.length;
