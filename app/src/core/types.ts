export type Id = string;
export interface Base { id: Id; updatedAt: number; rev: number; deleted: boolean }
export type Category = 'food' | 'lodging' | 'transport' | 'fuel' | 'groceries' | 'activities' | 'other';
export interface Group extends Base { name: string; icon: string; color: string; currency: string; createdAt: number; archivedAt?: number }
export interface Member extends Base { groupId: Id; name: string; phone?: string; joinOrder: number; joinedAt: number; leftAt?: number }
export interface Expense extends Base { groupId: Id; seq: number; payerId: Id; amountMinor: number; description: string; category: Category; occurredAt: number; forAll: boolean; participantIds: Id[] }
export interface Settlement extends Base { groupId: Id; fromId: Id; toId: Id; amountMinor: number; occurredAt: number; note?: string }
