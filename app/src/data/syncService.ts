import { createDriveStore } from './drive';
import { getToken, isGoogleConfigured, loadSignedIn, signedIn$ } from './googleAuth';
import { changeBus, repo } from './repo';
import { createSync } from './sync';

const store = createDriveStore(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '', getToken);
const sync = createSync(store, repo);
// A different account has a different Drive file: never keep the previous account's cached id.
signedIn$.subscribe((v) => { if (!v) store.reset?.(); });

export const syncState$ = sync.state$;
export const DEBOUNCE_MS = 3000;

/** Runs a sync only when Google sync is configured and the user chose it on this device. */
export async function syncIfEnabled(): Promise<void> {
  if (!isGoogleConfigured() || !signedIn$.get()) return;
  await sync.syncNow();
}

/** Manual trigger (button, right after sign-in). */
export const syncNow = (): Promise<void> => sync.syncNow();

/** Wires the automatic triggers: app open, debounced local changes, network return. Returns a cleanup. */
export function startSync(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onChange = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void syncIfEnabled(), DEBOUNCE_MS);
  };
  const onOnline = () => void syncIfEnabled();
  changeBus.addEventListener('hesba:changed', onChange);
  window.addEventListener('online', onOnline);
  void loadSignedIn().then(syncIfEnabled);
  return () => {
    clearTimeout(timer);
    changeBus.removeEventListener('hesba:changed', onChange);
    window.removeEventListener('online', onOnline);
  };
}
