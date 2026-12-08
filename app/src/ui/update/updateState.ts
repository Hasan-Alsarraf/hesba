/**
 * Whether a new version of the app is downloaded and waiting. The service-worker side
 * (registerUpdates.ts) reports it here; the banner reads it. Kept free of the PWA virtual module
 * so unit tests and the dev server can drive it.
 */
type Listener = () => void;

let apply: (() => Promise<void>) | null = null;
let ready = false;
const listeners = new Set<Listener>();
const notify = () => listeners.forEach((l) => l());

/** A new version is waiting; `activate` switches to it and reloads the page. */
export function setUpdateReady(activate: () => Promise<void>): void {
  apply = activate;
  ready = true;
  notify();
}

export const updateReady = (): boolean => ready;

export function subscribeUpdate(l: Listener): () => void {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** "Later": hide until the next new version. The waiting one still starts on the next full open. */
export function postponeUpdate(): void {
  ready = false;
  notify();
}

export async function applyUpdate(): Promise<void> {
  ready = false;
  notify();
  if (apply) await apply();
  else window.location.reload();
}

/** How often an open app asks the site for a new version (also on every return to the screen). */
export const UPDATE_CHECK_MS = 60 * 60 * 1000;
