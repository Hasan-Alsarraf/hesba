import type { Base, Group, Member, Expense, Settlement } from './types';

export interface Snapshot {
  schema: 1;
  groups: Group[];
  members: Member[];
  expenses: Expense[];
  settlements: Settlement[];
  exportedAt: number;
}

/** JSON.stringify with object keys sorted recursively, so output is independent of key insertion order. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(x => (x === undefined ? 'null' : canonical(x))).join(',') + ']';
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return '{' + Object.keys(o).sort().filter(k => o[k] !== undefined)
      .map(k => JSON.stringify(k) + ':' + canonical(o[k])).join(',') + '}';
  }
  return JSON.stringify(v) ?? 'null';
}

/** Total order: updatedAt, then rev, then canonical JSON text. Returns the winner. */
function pick<T extends Base>(x: T, y: T): T {
  if (x.updatedAt !== y.updatedAt) return x.updatedAt > y.updatedAt ? x : y;
  if (x.rev !== y.rev) return x.rev > y.rev ? x : y;
  return canonical(x) >= canonical(y) ? x : y;
}

function mergeCollection<T extends Base>(a: T[], b: T[]): T[] {
  const byId = new Map<string, T>();
  for (const r of [...a, ...b]) {
    const cur = byId.get(r.id);
    byId.set(r.id, cur === undefined ? r : pick(cur, r));
  }
  return [...byId.values()].sort((p, q) => (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
}

const COLLECTIONS = ['groups', 'members', 'expenses', 'settlements'] as const;

function validate(s: Snapshot): void {
  if (s === null || typeof s !== 'object' || (s as { schema: unknown }).schema !== 1) {
    throw new Error('Unsupported snapshot schema');
  }
  for (const k of COLLECTIONS) {
    if (!Array.isArray(s[k])) throw new Error(`Invalid snapshot: ${k} must be an array`);
  }
}

export function mergeSnapshots(a: Snapshot, b: Snapshot): Snapshot {
  validate(a);
  validate(b);
  return {
    schema: 1,
    groups: mergeCollection(a.groups, b.groups),
    members: mergeCollection(a.members, b.members),
    expenses: mergeCollection(a.expenses, b.expenses),
    settlements: mergeCollection(a.settlements, b.settlements),
    exportedAt: Math.max(a.exportedAt, b.exportedAt),
  };
}
