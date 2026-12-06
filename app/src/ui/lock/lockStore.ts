import { hashPin, isValidPin, verifyPin, type StoredPin } from '../../core/pin';
import { db } from '../../data/db';
import { clearStoredToken } from '../../data/googleAuth';
import { getSetting, setSetting } from '../../data/repo';
import { createStore, type Subscribable } from '../../data/sync';

export type LockStatus = 'loading' | 'locked' | 'unlocked';

/** The app locks again after being in the background at least this long. */
export const AUTO_LOCK_MS = 2 * 60_000;
export const PIN_KEY = 'pin';
/** Wrong tries allowed before a delay is added. */
export const FREE_TRIES = 5;
const BASE_DELAY_MS = 30_000;
const MAX_DELAY_MS = 15 * 60_000;
const FAIL_KEY = 'hesba.pinfail';

const status = createStore<LockStatus>('loading');
const hasPin = createStore<boolean>(false);
export const lockStatus$: Subscribable<LockStatus> = status;
export const hasPin$: Subscribable<boolean> = hasPin;

let stored: StoredPin | undefined;

const isStoredPin = (v: unknown): v is StoredPin =>
  typeof v === 'object' && v !== null && typeof (v as StoredPin).hash === 'string' && typeof (v as StoredPin).salt === 'string';

/** Reads the PIN setting: the app starts locked when one exists. */
export async function initLock(): Promise<void> {
  let v: unknown;
  try {
    v = await getSetting<unknown>(PIN_KEY);
  } catch {
    // IndexedDB unavailable: there is no data to protect on this device, so do not block the app.
    v = undefined;
  }
  stored = isStoredPin(v) ? v : undefined;
  hasPin.set(Boolean(stored));
  status.set(stored ? 'locked' : 'unlocked');
}

export function lockNow(): void {
  if (stored) status.set('locked');
}

// ---- wrong-PIN delay (persisted so a reload does not reset it) ----
interface FailState { count: number; until: number }

function readFails(): FailState {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(FAIL_KEY) ?? 'null');
    const f = raw as Partial<FailState> | null;
    if (f && typeof f.count === 'number' && typeof f.until === 'number') return { count: f.count, until: f.until };
  } catch { /* unavailable or corrupt: start fresh */ }
  return { count: 0, until: 0 };
}

function writeFails(f: FailState | null): void {
  try {
    if (f) localStorage.setItem(FAIL_KEY, JSON.stringify(f));
    else localStorage.removeItem(FAIL_KEY);
  } catch { /* in-memory protection is not needed for a screen lock */ }
}

/** Milliseconds left in the current wrong-PIN delay (0 when none). */
export function lockoutRemaining(now = Date.now()): number {
  return Math.max(0, readFails().until - now);
}

/** Delay after the n-th wrong try: nothing for the first 5, then 30s, doubling every further 5 tries. */
export function delayForFailures(count: number): number {
  if (count < FREE_TRIES || count % FREE_TRIES !== 0) return 0;
  return Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** (count / FREE_TRIES - 1));
}

export type UnlockResult = 'ok' | 'wrong' | 'delayed';

export async function tryUnlock(pin: string, now = Date.now()): Promise<UnlockResult> {
  if (!stored) { status.set('unlocked'); return 'ok'; }
  if (lockoutRemaining(now) > 0) return 'delayed';
  if (await verifyPin(pin, stored)) {
    writeFails(null);
    status.set('unlocked');
    return 'ok';
  }
  const count = readFails().count + 1;
  const delay = delayForFailures(count);
  writeFails({ count, until: delay ? now + delay : 0 });
  return delay ? 'delayed' : 'wrong';
}

// ---- managing the PIN (Settings) ----
export type PinChangeResult = 'ok' | 'invalid' | 'wrong';

async function save(pin: string): Promise<void> {
  const next = await hashPin(pin);
  await setSetting(PIN_KEY, next);
  stored = next;
  hasPin.set(true);
}

/** Sets or changes the PIN. When one exists the current PIN must be right. The session stays unlocked. */
export async function setPin(next: string, current?: string): Promise<PinChangeResult> {
  if (!isValidPin(next)) return 'invalid';
  if (stored && !(await verifyPin(current ?? '', stored))) return 'wrong';
  await save(next);
  writeFails(null);
  return 'ok';
}

export async function removePin(current: string): Promise<PinChangeResult> {
  if (stored && !(await verifyPin(current, stored))) return 'wrong';
  await clearPin();
  return 'ok';
}

/** Removes the PIN without asking for it: only for the "forgot PIN" flows below. */
export async function clearPin(): Promise<void> {
  await setSetting(PIN_KEY, null);
  stored = undefined;
  writeFails(null);
  hasPin.set(false);
  status.set('unlocked');
}

// ---- "forgot PIN" ----

/**
 * The one sanctioned physical wipe, only reached from the forgot-PIN screen after an explicit
 * double confirmation: deletes the whole local database and the device-local mirrors. The caller reloads.
 */
export async function wipeLocalData(): Promise<void> {
  await db.delete();
  clearStoredToken();
  try {
    localStorage.removeItem(FAIL_KEY);
    sessionStorage.clear();
  } catch { /* storage unavailable */ }
  stored = undefined;
}

/** Words the user must type to confirm the wipe. */
export const WIPE_WORDS = { ar: 'حذف', en: 'DELETE' } as const;

export const matchesWipeWord = (text: string, lang: 'ar' | 'en'): boolean =>
  text.trim().toLocaleUpperCase() === WIPE_WORDS[lang].toLocaleUpperCase();

// ---- auto-lock when the app returns from the background ----

/** Locks when the page was hidden for at least AUTO_LOCK_MS. Returns a cleanup function. */
export function watchVisibility(now: () => number = Date.now): () => void {
  let hiddenAt: number | null = null;
  const onChange = () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = now();
    } else {
      if (hiddenAt !== null && now() - hiddenAt >= AUTO_LOCK_MS) lockNow();
      hiddenAt = null;
    }
  };
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}
