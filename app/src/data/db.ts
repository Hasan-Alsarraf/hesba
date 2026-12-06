import Dexie, { type Table } from 'dexie';
import type { Expense, Group, Member, Settlement } from '../core/types';

export interface SettingRow { key: string; value: unknown }

export class HesbaDB extends Dexie {
  groups!: Table<Group, string>;
  members!: Table<Member, string>;
  expenses!: Table<Expense, string>;
  settlements!: Table<Settlement, string>;
  settings!: Table<SettingRow, string>;

  constructor(name = 'hesba') {
    super(name);
    this.version(1).stores({
      groups: 'id',
      members: 'id, groupId',
      expenses: 'id, groupId, [groupId+seq]',
      settlements: 'id, groupId',
      settings: 'key',
    });
  }
}

/** Opens a Hesba database by name (tests use several independent ones). */
export function openDb(name = 'hesba'): HesbaDB {
  return new HesbaDB(name);
}

export const db = openDb();

/** Fired (as 'hesba:changed') after every successful data write; sync listens to it. */
export const changeBus = new EventTarget();
