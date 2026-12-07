import { activeProvider$, completeCloudRedirect, loadActiveProvider, providerById, type RedirectOutcome } from './cloud';
import { changeBus, repo } from './repo';
import { createSync, RemoteError, type RemoteStore } from './sync';

/** Forwards to the store of whichever cloud service is active on this device. */
const current = () => {
  const p = providerById(activeProvider$.get());
  if (!p) throw new RemoteError(401, 'no cloud service connected');
  return p.store;
};
const store: RemoteStore = {
  read: () => current().read(),
  write: (s) => current().write(s),
  reset: () => providerById(activeProvider$.get())?.store.reset?.(),
};
const sync = createSync(store, repo);

export const syncState$ = sync.state$;
export const DEBOUNCE_MS = 3000;

/** Runs a sync only when a configured cloud service is connected on this device. */
export async function syncIfEnabled(): Promise<void> {
  const p = providerById(activeProvider$.get());
  if (!p?.configured()) return;
  await sync.syncNow();
}

/** Manual trigger (button, right after sign-in). */
export const syncNow = (): Promise<void> => sync.syncNow();

/**
 * Wires the automatic triggers: app open, debounced local changes, network return. First finishes
 * a Dropbox/OneDrive sign-in that just came back (onRedirect gets its outcome). Returns a cleanup.
 */
export function startSync(onRedirect?: (r: RedirectOutcome) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onChange = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void syncIfEnabled(), DEBOUNCE_MS);
  };
  const onOnline = () => void syncIfEnabled();
  changeBus.addEventListener('hesba:changed', onChange);
  window.addEventListener('online', onOnline);
  void (async () => {
    const r = await completeCloudRedirect().catch(() => null);
    if (r) onRedirect?.(r);
    await loadActiveProvider();
    await syncIfEnabled();
  })();
  return () => {
    clearTimeout(timer);
    changeBus.removeEventListener('hesba:changed', onChange);
    window.removeEventListener('online', onOnline);
  };
}
