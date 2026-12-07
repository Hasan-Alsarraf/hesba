import { describe, expect, it, vi } from 'vitest';
import { requestPersistentStorage } from '../../src/data/persist';

describe('requestPersistentStorage', () => {
  it('returns unsupported when the Storage API is missing', async () => {
    expect(await requestPersistentStorage(undefined)).toBe('unsupported');
  });

  it('does not ask again when already persisted', async () => {
    const persist = vi.fn(async () => true);
    const r = await requestPersistentStorage({ persisted: async () => true, persist });
    expect(r).toBe('persisted');
    expect(persist).not.toHaveBeenCalled();
  });

  it('asks and reports the browser decision', async () => {
    expect(await requestPersistentStorage({ persisted: async () => false, persist: async () => true })).toBe('persisted');
    expect(await requestPersistentStorage({ persisted: async () => false, persist: async () => false })).toBe('denied');
  });

  it('treats a throwing browser as denied', async () => {
    const r = await requestPersistentStorage({
      persisted: async () => false,
      persist: async () => { throw new Error('nope'); },
    });
    expect(r).toBe('denied');
  });
});
