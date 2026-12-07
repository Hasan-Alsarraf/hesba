import { createDriveStore } from '../drive';
import {
  clearStoredToken, getToken as googleToken, isGoogleConfigured, preloadGoogle, signIn as googleSignIn, signOut as googleSignOut,
} from '../googleAuth';
import { getSetting, setSetting } from '../repo';
import { createStore, type RemoteStore, type Subscribable } from '../sync';
import { createDropboxStore, dropboxAuth, revokeDropbox } from './dropbox';
import { createOneDriveStore, onedriveAuth } from './onedrive';
import { finishRedirect, type AuthPurpose, type ProviderId, type RedirectOutcome } from './redirectAuth';

export type { ProviderId, RedirectOutcome } from './redirectAuth';

export interface CloudProvider {
  id: ProviderId;
  /** Brand name shown in the UI (not translated). */
  name: string;
  configured(): boolean;
  /** True when sign-in leaves the page and comes back (Dropbox, OneDrive); Google uses a popup. */
  redirects: boolean;
  preload(): void;
  /** Interactive sign-in; must run from a tap. Redirecting providers never resolve (the page leaves). */
  signIn(purpose?: AuthPurpose): Promise<void>;
  /** Revoke/forget this device's session. */
  signOut(): Promise<void>;
  /** Forget tokens locally without any network call (used by the wipe). */
  forget(): void;
  store: RemoteStore;
}

const google: CloudProvider = {
  id: 'google',
  name: 'Google Drive',
  configured: isGoogleConfigured,
  redirects: false,
  preload: preloadGoogle,
  signIn: () => googleSignIn(),
  signOut: googleSignOut,
  forget: clearStoredToken,
  store: createDriveStore(import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '', googleToken),
};

const dropbox: CloudProvider = {
  id: 'dropbox',
  name: 'Dropbox',
  configured: dropboxAuth.configured,
  redirects: true,
  preload: () => {},
  signIn: (p) => dropboxAuth.signIn(p),
  signOut: async () => { await revokeDropbox(); dropboxAuth.clear(); },
  forget: dropboxAuth.clear,
  store: createDropboxStore(dropboxAuth.getToken),
};

const onedrive: CloudProvider = {
  id: 'onedrive',
  name: 'OneDrive',
  configured: onedriveAuth.configured,
  redirects: true,
  preload: () => {},
  signIn: (p) => onedriveAuth.signIn(p),
  signOut: async () => { onedriveAuth.clear(); },
  forget: onedriveAuth.clear,
  store: createOneDriveStore(onedriveAuth.getToken),
};

export const PROVIDERS: readonly CloudProvider[] = [google, dropbox, onedrive];
export const providerById = (id: ProviderId | null | undefined): CloudProvider | undefined => PROVIDERS.find((p) => p.id === id);
export const anyProviderConfigured = (): boolean => PROVIDERS.some((p) => p.configured());

const PROVIDER_KEY = 'syncProvider';
const LEGACY_GOOGLE_KEY = 'googleSignedIn';

/** The service this device syncs with, or null. Survives token expiry (then the state is "needsLogin"). */
const active = createStore<ProviderId | null>(null);
export const activeProvider$: Subscribable<ProviderId | null> = active;

export async function loadActiveProvider(): Promise<ProviderId | null> {
  let id = (await getSetting<ProviderId | null>(PROVIDER_KEY)) ?? null;
  if (id === null && (await getSetting<boolean>(LEGACY_GOOGLE_KEY)) === true) id = 'google'; // before multi-cloud
  if (id !== null && !providerById(id)) id = null;
  active.set(id);
  return id;
}

async function setActive(id: ProviderId | null): Promise<void> {
  await setSetting(PROVIDER_KEY, id);
  if (id !== 'google') await setSetting(LEGACY_GOOGLE_KEY, false);
  active.set(id);
}

/** Popup providers: sign in and switch now. Redirect providers: leave the page (connect() finishes on return). */
export async function connect(id: ProviderId): Promise<void> {
  const p = providerById(id);
  if (!p) throw new Error(`Unknown provider ${id}`);
  const prev = providerById(active.get());
  await p.signIn('connect');
  if (prev && prev.id !== id) await prev.signOut().catch(() => {});
  p.store.reset?.();
  await setActive(id);
}

export async function disconnect(): Promise<void> {
  const p = providerById(active.get());
  await setActive(null);
  if (p) {
    p.store.reset?.();
    await p.signOut().catch(() => {});
  }
}

/** Forget every provider's tokens on this device (no network). */
export function forgetAllTokens(): void {
  for (const p of PROVIDERS) p.forget();
}

/** The outcome of a sign-in that came back to the app on this page load (shown once in Settings). */
const outcome = createStore<RedirectOutcome | null>(null);
export const redirectOutcome$: Subscribable<RedirectOutcome | null> & { set(v: RedirectOutcome | null): void } = outcome;

/** Call once at start-up, before syncing: completes a Dropbox/OneDrive sign-in that just returned. */
export async function completeCloudRedirect(): Promise<RedirectOutcome | null> {
  const r = await finishRedirect([dropboxAuth, onedriveAuth]);
  if (r?.ok && r.purpose === 'connect') {
    const prev = providerById(active.get() ?? (await loadActiveProvider()));
    if (prev && prev.id !== r.provider) await prev.signOut().catch(() => {});
    providerById(r.provider)?.store.reset?.();
    await setActive(r.provider);
  }
  if (r && r.purpose === 'connect') {
    outcome.set(r);
    location.hash = '#/settings';
  }
  return r;
}
