// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'hesba.gtoken';
const fresh = async () => {
  vi.resetModules();
  return import('../../src/data/googleAuth');
};

describe('Google token storage', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it('a token saved before a relaunch (localStorage) is still used while it has not expired', async () => {
    localStorage.setItem(KEY, JSON.stringify({ token: 'tok', exp: Date.now() + 30 * 60_000 }));
    const { getToken } = await fresh();
    await expect(getToken()).resolves.toBe('tok');
  });

  it('an expired token is rejected with 401 and removed from storage', async () => {
    localStorage.setItem(KEY, JSON.stringify({ token: 'old', exp: Date.now() - 1000 }));
    const { getToken } = await fresh();
    await expect(getToken()).rejects.toMatchObject({ status: 401 });
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});
