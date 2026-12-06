// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/data/db';
import { getSetting, repo } from '../../src/data/repo';
import {
  AUTO_LOCK_MS, clearPin, delayForFailures, hasPin$, initLock, lockNow, lockStatus$, lockoutRemaining,
  matchesWipeWord, removePin, setPin, tryUnlock, watchVisibility, wipeLocalData,
} from '../../src/ui/lock/lockStore';

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  await initLock();
});

describe('lock store', () => {
  it('starts unlocked when no PIN exists, and locked after reload when one does', async () => {
    expect(lockStatus$.get()).toBe('unlocked');
    expect(await setPin('1234')).toBe('ok');
    expect(hasPin$.get()).toBe(true);
    // Setting a PIN does not lock the current session...
    expect(lockStatus$.get()).toBe('unlocked');
    // ...but the next app open does, and the PIN is not stored as text.
    await initLock();
    expect(lockStatus$.get()).toBe('locked');
    const row = await getSetting<{ hash: string; salt: string }>('pin');
    expect(JSON.stringify(row)).not.toContain('1234');
  });

  it('wrong PIN keeps it locked, right PIN (also in Arabic digits) unlocks', async () => {
    await setPin('1234');
    await initLock();
    expect(await tryUnlock('9999')).toBe('wrong');
    expect(lockStatus$.get()).toBe('locked');
    expect(await tryUnlock('١٢٣٤')).toBe('ok');
    expect(lockStatus$.get()).toBe('unlocked');
  });

  it('adds an increasing delay after 5 wrong tries, kept across reloads', async () => {
    await setPin('1234');
    await initLock();
    const t0 = 1_000_000;
    for (let i = 0; i < 4; i++) expect(await tryUnlock('0000', t0)).toBe('wrong');
    expect(await tryUnlock('0000', t0)).toBe('delayed');
    expect(lockoutRemaining(t0)).toBe(30_000);
    // Even the right PIN is refused during the delay, and it survives re-reading state.
    expect(await tryUnlock('1234', t0 + 1000)).toBe('delayed');
    expect(lockStatus$.get()).toBe('locked');
    expect(await tryUnlock('1234', t0 + 30_001)).toBe('ok');
    expect(delayForFailures(10)).toBe(60_000);
    expect(delayForFailures(6)).toBe(0);
  });

  it('change requires the current PIN; remove requires it too', async () => {
    await setPin('1234');
    expect(await setPin('5678', '0000')).toBe('wrong');
    expect(await setPin('12', '1234')).toBe('invalid');
    expect(await setPin('5678', '1234')).toBe('ok');
    expect(await removePin('1234')).toBe('wrong');
    expect(hasPin$.get()).toBe(true);
    expect(await removePin('5678')).toBe('ok');
    expect(hasPin$.get()).toBe(false);
    await initLock();
    expect(lockStatus$.get()).toBe('unlocked');
  });

  it('locks after 2 minutes in the background but not after a short switch', async () => {
    await setPin('1234');
    let now = 0;
    const stop = watchVisibility(() => now);
    const setVisibility = (v: 'hidden' | 'visible') => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: v });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    setVisibility('hidden');
    now = AUTO_LOCK_MS - 1;
    setVisibility('visible');
    expect(lockStatus$.get()).toBe('unlocked');
    setVisibility('hidden');
    now += AUTO_LOCK_MS;
    setVisibility('visible');
    expect(lockStatus$.get()).toBe('locked');
    stop();
  });

  it('lockNow does nothing without a PIN', () => {
    lockNow();
    expect(lockStatus$.get()).toBe('unlocked');
  });

  it('clearPin (Google reset) removes the PIN and unlocks, keeping the data', async () => {
    const g = await repo.createGroup({ name: 'رحلة', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    await setPin('1234');
    await initLock();
    await clearPin();
    expect(lockStatus$.get()).toBe('unlocked');
    expect(await getSetting('pin')).toBeNull();
    expect((await repo.getGroup(g.id))?.name).toBe('رحلة');
  });
});

describe('forgot PIN without Google: the one sanctioned wipe', () => {
  it('requires the exact confirm word per language', () => {
    expect(matchesWipeWord('حذف', 'ar')).toBe(true);
    expect(matchesWipeWord(' delete ', 'en')).toBe(true);
    expect(matchesWipeWord('delet', 'en')).toBe(false);
    expect(matchesWipeWord('', 'ar')).toBe(false);
    expect(matchesWipeWord('DELETE', 'ar')).toBe(false);
  });

  it('deletes all local data and the PIN, leaving a fresh empty database', async () => {
    const g = await repo.createGroup({ name: 'رحلة', icon: '🏖️', color: '#ff5e7a', currency: 'KWD' });
    const m = await repo.addMember(g.id, { name: 'حسن', phone: '' }, 'now');
    await repo.saveExpense({ groupId: g.id, payerId: m.id, amountMinor: 1000, description: 'x', category: 'food', occurredAt: 1, forAll: true, participantIds: [m.id] });
    await setPin('1234');
    localStorage.setItem('hesba.gtoken', JSON.stringify({ token: 'tok', exp: Date.now() + 60_000 }));

    await wipeLocalData();
    expect(localStorage.getItem('hesba.gtoken')).toBeNull();
    await db.open(); // what a reload does

    expect(await db.groups.count()).toBe(0);
    expect(await db.members.count()).toBe(0);
    expect(await db.expenses.count()).toBe(0);
    expect(await getSetting('pin')).toBeUndefined();
    await initLock();
    expect(lockStatus$.get()).toBe('unlocked');
  });
});
