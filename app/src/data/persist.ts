/**
 * Ask the browser to keep this app's data (IndexedDB) under persistent storage,
 * so it is not evicted automatically under storage pressure or inactivity.
 * Best effort: browsers may decline or not support it; the app works either way.
 * Clearing site data by the user still deletes everything — that is what backups and sync are for.
 */
export type PersistResult = 'persisted' | 'denied' | 'unsupported';

export async function requestPersistentStorage(
  storage: Pick<StorageManager, 'persist' | 'persisted'> | undefined = globalThis.navigator?.storage,
): Promise<PersistResult> {
  if (!storage?.persist || !storage.persisted) return 'unsupported';
  try {
    if (await storage.persisted()) return 'persisted';
    return (await storage.persist()) ? 'persisted' : 'denied';
  } catch {
    return 'denied';
  }
}
