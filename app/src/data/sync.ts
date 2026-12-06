import { mergeSnapshots, type Snapshot } from '../core/merge';
import type { Repo } from './repo';

export interface Subscribable<T> {
  get(): T;
  subscribe(fn: (v: T) => void): () => void;
}

/** Tiny observable value used for sync state and the signed-in flag. */
export function createStore<T>(initial: T): Subscribable<T> & { set(v: T): void } {
  let value = initial;
  const fns = new Set<(v: T) => void>();
  return {
    get: () => value,
    set(v) {
      if (Object.is(v, value)) return;
      value = v;
      fns.forEach((fn) => fn(v));
    },
    subscribe(fn) {
      fns.add(fn);
      return () => { fns.delete(fn); };
    },
  };
}

export interface RemoteStore {
  read(): Promise<Snapshot | null>;
  write(s: Snapshot): Promise<void>;
  /** Forget any cached remote identity (e.g. file id) after sign-out / account change. */
  reset?(): void;
}

/** An HTTP-level failure from the remote store. status 401/403 means the Google session is gone. */
export class RemoteError extends Error {
  status: number;
  constructor(status: number, message?: string) {
    super(message ?? `Remote error ${status}`);
    this.name = 'RemoteError';
    this.status = status;
  }
}

export type SyncState = 'idle' | 'syncing' | 'ok' | 'offline' | 'needsLogin' | 'error';

class InvalidRemoteError extends Error {
  constructor() {
    super('Remote data is not a valid Hesba snapshot');
    this.name = 'InvalidRemoteError';
  }
}

const COLLECTIONS = ['groups', 'members', 'expenses', 'settlements'] as const;

const isRecord = (r: unknown): boolean => {
  if (r === null || typeof r !== 'object') return false;
  const o = r as Record<string, unknown>;
  return typeof o.id === 'string' && o.id !== ''
    && typeof o.updatedAt === 'number' && Number.isFinite(o.updatedAt)
    && typeof o.rev === 'number' && Number.isFinite(o.rev)
    && typeof o.deleted === 'boolean';
};

/** Shape check for data coming from outside (Drive, backup files) before it is allowed near the local database. */
export function isValidSnapshot(x: unknown): x is Snapshot {
  if (x === null || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  if (o.schema !== 1) return false;
  if (typeof o.exportedAt !== 'number' || !Number.isFinite(o.exportedAt)) return false;
  return COLLECTIONS.every((k) => Array.isArray(o[k]) && (o[k] as unknown[]).every(isRecord));
}

export function classifyError(err: unknown): SyncState {
  if (err instanceof RemoteError) {
    if (err.status === 401 || err.status === 403) return 'needsLogin';
    return err.status === 0 ? 'offline' : 'error';
  }
  if (err instanceof TypeError) return 'offline'; // fetch rejects with TypeError when the network is down
  return 'error';
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

const emptySnapshot = (): Snapshot => ({ schema: 1, groups: [], members: [], expenses: [], settlements: [], exportedAt: 0 });

export function createSync(store: RemoteStore, repo: Repo): { syncNow(): Promise<void>; state$: Subscribable<SyncState> } {
  const state = createStore<SyncState>('idle');

  async function run(): Promise<void> {
    if (isOffline()) { state.set('offline'); return; }
    state.set('syncing');
    try {
      const remote = await store.read();
      if (remote !== null && !isValidSnapshot(remote)) throw new InvalidRemoteError();
      const local = await repo.exportSnapshot();
      const merged = mergeSnapshots(local, remote ?? emptySnapshot());
      await repo.importSnapshot(merged);
      await store.write(merged);
      await repo.setSetting('lastSyncAt', Date.now());
      state.set('ok');
    } catch (err) {
      state.set(isOffline() ? 'offline' : classifyError(err));
    }
  }

  // Runs never overlap; any number of calls during a run collapse into one follow-up run.
  let running: Promise<void> | null = null;
  let queued: Promise<void> | null = null;
  function start(): Promise<void> {
    const p: Promise<void> = run().finally(() => { if (running === p) running = null; });
    running = p;
    return p;
  }
  function syncNow(): Promise<void> {
    if (!running) return start();
    queued ??= running.then(() => { queued = null; return start(); });
    return queued;
  }

  return { syncNow, state$: state };
}
