// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const KEY = 'hesba.gtoken';
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const fresh = async () => {
  vi.resetModules();
  return import('../../src/data/googleAuth');
};

describe('Google token storage', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

  it('a token saved before a relaunch (localStorage) is still used while it has not expired', async () => {
    localStorage.setItem(KEY, JSON.stringify({ token: 'tok', exp: Date.now() + 30 * 60_000, scope: SCOPE }));
    const { getToken } = await fresh();
    await expect(getToken()).resolves.toBe('tok');
  });

  it('an expired token is rejected with 401 and removed from storage', async () => {
    localStorage.setItem(KEY, JSON.stringify({ token: 'old', exp: Date.now() - 1000, scope: SCOPE }));
    const { getToken } = await fresh();
    await expect(getToken()).rejects.toMatchObject({ status: 401 });
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('a token from the hidden-folder version (drive.appdata, or no scope saved) asks for sign-in again', async () => {
    localStorage.setItem(KEY, JSON.stringify({ token: 'a', exp: Date.now() + 30 * 60_000 }));
    let m = await fresh();
    await expect(m.getToken()).rejects.toMatchObject({ status: 401 });
    localStorage.setItem(KEY, JSON.stringify({ token: 'b', exp: Date.now() + 30 * 60_000, scope: 'https://www.googleapis.com/auth/drive.appdata' }));
    m = await fresh();
    await expect(m.getToken()).rejects.toMatchObject({ status: 401 });
  });
});
