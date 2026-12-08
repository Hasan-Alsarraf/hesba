import type { Table } from 'dexie';
import type { Base, Expense, Group, Id, Member, Settlement } from '../core/types';
import { canHardDelete, joinFromStartImpact } from '../core/membership';
import { mergeSnapshots, type Snapshot } from '../core/merge';
import { changeBus, db, type HesbaDB } from './db';

export { changeBus };

export type RepoErrorCode = 'CURRENCY_LOCKED' | 'MEMBER_HAS_RECORDS' | 'INVALID_EXPENSE' | 'NOT_FOUND';
export class RepoError extends Error {
  code: RepoErrorCode;
  constructor(code: RepoErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
    this.name = 'RepoError';
  }
}

function fresh<T extends object>(rest: T): T & Base {
  return { ...rest, id: crypto.randomUUID(), updatedAt: Date.now(), rev: 1, deleted: false };
}

/** Bumps rev and sets updatedAt strictly greater than the record's previous updatedAt. */
function touch<T extends Base>(prev: T, next: T): T {
  return { ...next, rev: prev.rev + 1, updatedAt: Math.max(Date.now(), prev.updatedAt + 1) };
}

async function must<T>(p: Promise<T | undefined>, what: string): Promise<T> {
  const v = await p;
  if (v === undefined) throw new RepoError('NOT_FOUND', `${what} not found`);
  return v;
}

/** Records deleted this long before their group count as deleted with it (deleteGroup marks all in one transaction). */
const RESTORE_WINDOW_MS = 60_000;

const PROTECTED =new Set(['id', 'createdAt', 'rev', 'updatedAt', 'deleted']);

// ---- phone ----
const AR = '٠١٢٣٤٥٦٧٨٩';
const FA = '۰۱۲۳۴۵۶۷۸۹';
export function normalizePhone(raw: string): string {
  let s = raw.replace(/[٠-٩]/g, (c) => String(AR.indexOf(c))).replace(/[۰-۹]/g, (c) => String(FA.indexOf(c)));
  s = s.replace(/[\s\-().\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
  if (s.startsWith('00')) s = '+' + s.slice(2);
  if (!s.startsWith('+')) s = '+965' + s;
  return s;
}

// ---- reads ----
interface ReadOpts { includeDeleted?: boolean }
const live = <T extends Base>(rows: T[], o?: ReadOpts) => (o?.includeDeleted ? rows : rows.filter((r) => !r.deleted));


/** Builds a repo bound to one Dexie database (tests use two independent ones). */
export function createRepo(db: HesbaDB, bus: EventTarget = changeBus) {
  function emit(): void {
    bus.dispatchEvent(new Event('hesba:changed'));
    if (bus === changeBus && typeof window !== 'undefined') window.dispatchEvent(new Event('hesba:changed'));
  }

  // ---- settings (device-local; not part of Snapshot; no change event) ----
  async function getSetting<T>(key: string): Promise<T | undefined> {
    return (await db.settings.get(key))?.value as T | undefined;
  }
  async function setSetting(key: string, value: unknown): Promise<void> {
    await db.settings.put({ key, value });
  }
  async function getDeviceId(): Promise<string> {
    return db.transaction('rw', db.settings, async () => {
      const cur = await getSetting<string>('deviceId');
      if (cur) return cur;
      const id = crypto.randomUUID();
      await setSetting('deviceId', id);
      return id;
    });
  }

  async function listGroups(o?: ReadOpts): Promise<Group[]> {
    return live(await db.groups.toArray(), o);
  }
  async function getGroup(id: Id): Promise<Group | undefined> {
    return db.groups.get(id);
  }
  async function listMembers(groupId: Id, o?: ReadOpts): Promise<Member[]> {
    return live(await db.members.where('groupId').equals(groupId).toArray(), o).sort((a, b) => a.joinOrder - b.joinOrder);
  }
  async function listExpenses(groupId: Id, o?: ReadOpts): Promise<Expense[]> {
    return live(await db.expenses.where('groupId').equals(groupId).toArray(), o).sort((a, b) => a.seq - b.seq);
  }
  async function listSettlements(groupId: Id, o?: ReadOpts): Promise<Settlement[]> {
    return live(await db.settlements.where('groupId').equals(groupId).toArray(), o);
  }
  /** Number of expenses that joining 'fromStart' would modify (for UI confirmation). */
  async function previewJoinFromStart(groupId: Id): Promise<number> {
    return joinFromStartImpact(await listExpenses(groupId), '__preview__').affected.length;
  }

  // ---- writes ----
  async function setDeleted<T extends Base>(table: { get(id: string): Promise<T | undefined>; put(r: T): Promise<unknown> }, id: Id, deleted: boolean, what: string) {
    await db.transaction('rw', db.groups, db.members, db.expenses, db.settlements, async () => {
      const prev = await must(table.get(id), what);
      await table.put(touch(prev, { ...prev, deleted }));
    });
    emit();
  }

  async function memberOf(id: Id): Promise<Member> {
    return must(db.members.get(id), 'member');
  }

  /** Single source of truth for the currency lock: any expense row counts, soft-deleted included (they can be restored). */
  async function isCurrencyLockedTx(groupId: Id): Promise<boolean> {
    return (await db.expenses.where('groupId').equals(groupId).count()) > 0;
  }
  const isCurrencyLocked = isCurrencyLockedTx;

  const api = {
    async createGroup(input: { name: string; icon: string; color: string; currency: string }): Promise<Group> {
      const g: Group = { ...fresh(input), createdAt: Date.now() };
      await db.groups.add(g);
      emit();
      return g;
    },

    async updateGroup(id: Id, patch: Partial<Group>): Promise<void> {
      await db.transaction('rw', db.groups, db.expenses, async () => {
        const prev = await must(db.groups.get(id), 'group');
        const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => !PROTECTED.has(k))) as Partial<Group>;
        if (clean.currency !== undefined && clean.currency !== prev.currency
          && await isCurrencyLockedTx(id)) {
          throw new RepoError('CURRENCY_LOCKED', 'Cannot change currency of a group with expenses');
        }
        await db.groups.put(touch(prev, { ...prev, ...clean }));
      });
      emit();
    },

    /** Deletes a whole group: the group and all its members, expenses and settlements (soft, so it syncs). */
    async deleteGroup(id: Id): Promise<void> {
      await db.transaction('rw', db.groups, db.members, db.expenses, db.settlements, async () => {
        const prev = await must(db.groups.get(id), 'group');
        const markAll = async <T extends Base & { groupId: Id }>(table: Table<T, Id>) => {
          for (const r of await table.where('groupId').equals(id).toArray()) {
            if (!r.deleted) await table.put(touch(r, { ...r, deleted: true }));
          }
        };
        await markAll(db.members);
        await markAll(db.expenses);
        await markAll(db.settlements);
        await db.groups.put(touch(prev, { ...prev, deleted: true }));
      });
      emit();
    },

    /**
     * Undoes deleteGroup: brings back the group and the records deleted together with it. Records
     * the user deleted on their own earlier (an expense removed days before) stay deleted: those
     * were marked well before the group, while deleteGroup marks everything within one moment.
     */
    async restoreGroup(id: Id): Promise<void> {
      await db.transaction('rw', db.groups, db.members, db.expenses, db.settlements, async () => {
        const prev = await must(db.groups.get(id), 'group');
        if (!prev.deleted) return;
        const since = prev.updatedAt - RESTORE_WINDOW_MS;
        const unmark = async <T extends Base & { groupId: Id }>(table: Table<T, Id>) => {
          for (const r of await table.where('groupId').equals(id).toArray()) {
            if (r.deleted && r.updatedAt >= since) await table.put(touch(r, { ...r, deleted: false }));
          }
        };
        await unmark(db.members);
        await unmark(db.expenses);
        await unmark(db.settlements);
        await db.groups.put(touch(prev, { ...prev, deleted: false }));
      });
      emit();
    },

    /**
     * "Import backup": the user picked this file to get its trips back. Merges it like a sync, then
     * restores every trip of the file that is still deleted here (deleted after the file was made,
     * or already deleted inside the file). Returns the restored trips, so the UI can offer Undo.
     */
    async importBackup(s: Snapshot): Promise<Group[]> {
      await api.importSnapshot(s);
      const restored: Group[] = [];
      for (const id of new Set(s.groups.map((g) => g.id))) {
        const g = await db.groups.get(id);
        if (g?.deleted) {
          await api.restoreGroup(id);
          restored.push(g);
        }
      }
      return restored;
    },

    async addMember(groupId: Id, input: { name: string; phone?: string }, mode: 'now' | 'fromStart'): Promise<Member> {
      const member = await db.transaction('rw', db.groups, db.members, db.expenses, async () => {
        await must(db.groups.get(groupId), 'group');
        const existing = await db.members.where('groupId').equals(groupId).toArray();
        const joinOrder = existing.reduce((m, x) => Math.max(m, x.joinOrder), -1) + 1;
        const phone = input.phone !== undefined && input.phone.trim() !== '' ? normalizePhone(input.phone) : undefined;
        // Present "from the start" (joinedAt 0) when joining 'fromStart' or while the group has no
        // expenses at all (soft-deleted included): back-dated expenses then default to everyone.
        const noExpenses = (await db.expenses.where('groupId').equals(groupId).count()) === 0;
        const joinedAt = mode === 'fromStart' || noExpenses ? 0 : Date.now();
        const m: Member = {
          ...fresh({ groupId, name: input.name, joinOrder, joinedAt }),
          ...(phone !== undefined ? { phone } : {}),
        };
        await db.members.add(m);
        if (mode === 'fromStart') {
          const all = await db.expenses.where('groupId').equals(groupId).toArray();
          const { affected, updated } = joinFromStartImpact(all, m.id);
          const prevById = new Map(affected.map((e) => [e.id, e]));
          await db.expenses.bulkPut(updated.map((u) => touch(prevById.get(u.id)!, u)));
        }
        return m;
      });
      emit();
      return member;
    },

    async updateMember(id: Id, input: { name: string; phone?: string }): Promise<void> {
      await db.transaction('rw', db.members, async () => {
        const prev = await memberOf(id);
        const next: Member = { ...prev, name: input.name };
        delete next.phone;
        if (input.phone !== undefined && input.phone.trim() !== '') next.phone = normalizePhone(input.phone);
        await db.members.put(touch(prev, next));
      });
      emit();
    },

    async leaveMember(id: Id, at: number): Promise<void> {
      await db.transaction('rw', db.members, async () => {
        const prev = await memberOf(id);
        await db.members.put(touch(prev, { ...prev, leftAt: at }));
      });
      emit();
    },

    async rejoinMember(id: Id): Promise<void> {
      await db.transaction('rw', db.members, async () => {
        const prev = await memberOf(id);
        const next = { ...prev };
        delete next.leftAt;
        await db.members.put(touch(prev, next));
      });
      emit();
    },

    async deleteMember(id: Id): Promise<void> {
      await db.transaction('rw', db.members, db.expenses, db.settlements, async () => {
        const prev = await memberOf(id);
        const [es, ss] = await Promise.all([
          db.expenses.where('groupId').equals(prev.groupId).toArray(),
          db.settlements.where('groupId').equals(prev.groupId).toArray(),
        ]);
        if (!canHardDelete(id, es, ss)) throw new RepoError('MEMBER_HAS_RECORDS', 'Member has expenses or settlements');
        await db.members.put(touch(prev, { ...prev, deleted: true }));
      });
      emit();
    },

    async saveExpense(input: Omit<Expense, keyof Base | 'seq'> & { id?: Id }): Promise<Expense> {
      const saved = await db.transaction('rw', db.members, db.expenses, async () => {
        if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) {
          throw new RepoError('INVALID_EXPENSE', 'amountMinor must be a positive safe integer');
        }
        if (input.participantIds.length === 0) throw new RepoError('INVALID_EXPENSE', 'participants required');
        const { id, ...rest } = input;
        const prev = id !== undefined ? await db.expenses.get(id) : undefined;
        const members = await db.members.where('groupId').equals(input.groupId).toArray();
        // On an edit, people already on the stored expense stay allowed even if deleted since (e.g. a
        // synced delete): dropping them would silently re-split an earlier expense. Newly added
        // people must be live members.
        const same = prev && prev.groupId === input.groupId ? prev : undefined;
        const keptParts = new Set(same?.participantIds ?? []);
        const live = new Set(members.filter((m) => !m.deleted).map((m) => m.id));
        const known = new Set(members.map((m) => m.id));
        const payerOk = known.has(input.payerId) && (live.has(input.payerId) || same?.payerId === input.payerId);
        const partsOk = input.participantIds.every((p) => known.has(p) && (live.has(p) || keptParts.has(p)));
        if (!payerOk || !partsOk) {
          throw new RepoError('INVALID_EXPENSE', 'payer/participants must be members of the group');
        }
        if (prev) {
          const next = touch(prev, { ...prev, ...rest, seq: prev.seq });
          await db.expenses.put(next);
          return next;
        }
        const all = await db.expenses.where('groupId').equals(input.groupId).toArray();
        const seq = all.reduce((m, x) => Math.max(m, x.seq), -1) + 1;
        const e: Expense = { ...fresh({ ...rest, seq }), ...(id !== undefined ? { id } : {}) };
        await db.expenses.add(e);
        return e;
      });
      emit();
      return saved;
    },

    deleteExpense: (id: Id) => setDeleted(db.expenses, id, true, 'expense'),
    restoreExpense: (id: Id) => setDeleted(db.expenses, id, false, 'expense'),

    async addSettlement(input: Omit<Settlement, keyof Base>): Promise<Settlement> {
      const s: Settlement = fresh(input);
      await db.settlements.add(s);
      emit();
      return s;
    },
    deleteSettlement: (id: Id) => setDeleted(db.settlements, id, true, 'settlement'),
    restoreSettlement: (id: Id) => setDeleted(db.settlements, id, false, 'settlement'),

    /** Includes soft-deleted records (tombstones are needed for sync). */
    async exportSnapshot(): Promise<Snapshot> {
      return db.transaction('r', db.groups, db.members, db.expenses, db.settlements, async () => ({
        schema: 1 as const,
        groups: await db.groups.toArray(),
        members: await db.members.toArray(),
        expenses: await db.expenses.toArray(),
        settlements: await db.settlements.toArray(),
        exportedAt: Date.now(),
      }));
    },

    /**
     * Merge-then-write in one transaction. Only records that differ from local are written, and
     * hesba:changed is emitted only if something actually changed, so a sync that pulls
     * identical data does not trigger another upload (no sync loop).
     */
    async importSnapshot(s: Snapshot): Promise<void> {
      const changed = await db.transaction('rw', db.groups, db.members, db.expenses, db.settlements, async () => {
        const local = await api.exportSnapshot();
        const merged = mergeSnapshots(local, s);
        let any = false;
        for (const k of ['groups', 'members', 'expenses', 'settlements'] as const) {
          const before = new Map((local[k] as Base[]).map((r) => [r.id, stable(r)]));
          const diff = (merged[k] as Base[]).filter((r) => before.get(r.id) !== stable(r));
          if (diff.length === 0) continue;
          any = true;
          await (db[k] as unknown as { bulkPut(r: Base[]): Promise<unknown> }).bulkPut(diff);
        }
        return any;
      });
      if (changed) emit();
    },
  };

  return { ...api, getSetting, setSetting, getDeviceId, listGroups, getGroup, listMembers, listExpenses, listSettlements, previewJoinFromStart, isCurrencyLocked };
}

export type Repo = ReturnType<typeof createRepo>;

const def = createRepo(db);
export const repo = def;
export const {
  getSetting, setSetting, getDeviceId, listGroups, getGroup, listMembers, listExpenses, listSettlements, previewJoinFromStart, isCurrencyLocked,
} = def;


function stable(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v !== null && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return '{' + Object.keys(o).sort().filter((k) => o[k] !== undefined).map((k) => JSON.stringify(k) + ':' + stable(o[k])).join(',') + '}';
  }
  return JSON.stringify(v) ?? 'null';
}
