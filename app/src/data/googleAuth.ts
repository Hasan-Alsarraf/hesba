import { getSetting, setSetting } from './repo';
import { createStore, RemoteError, type Subscribable } from './sync';

/** Only files this app creates (the visible My Drive/Hesba folder): a non-sensitive scope. */
export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GSI_URL = 'https://accounts.google.com/gsi/client';
const TOKEN_KEY = 'hesba.gtoken';
const SIGNED_IN_KEY = 'googleSignedIn';

export const isGoogleConfigured = (): boolean => Boolean(import.meta.env.VITE_GOOGLE_CLIENT_ID);
const clientId = (): string => import.meta.env.VITE_GOOGLE_CLIENT_ID ?? '';

interface TokenResponse { access_token?: string; expires_in?: number | string; scope?: string; error?: string }
interface TokenClient { requestAccessToken(o?: { prompt?: string }): void }
interface GoogleOAuth2 {
  initTokenClient(c: {
    client_id: string; scope: string;
    callback: (r: TokenResponse) => void;
    error_callback: (e: { type?: string }) => void;
  }): TokenClient;
  revoke(token: string, done?: () => void): void;
}
const oauth2 = (): GoogleOAuth2 | undefined =>
  (window as unknown as { google?: { accounts?: { oauth2?: GoogleOAuth2 } } }).google?.accounts?.oauth2;

const hasScope = (granted: string): boolean => granted.split(' ').includes(GOOGLE_SCOPE);

interface StoredToken { token: string; exp: number; scope: string }
let memory: StoredToken | null = null;

/**
 * The access token lives in localStorage (not sessionStorage, which iOS clears when it kills the
 * PWA), bounded by its expiry: an expired token is dropped as soon as it is read.
 */
function loadStored(): StoredToken | null {
  if (!memory) {
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null');
      const t = raw as Partial<StoredToken> | null;
      // A token without the current scope (e.g. from the hidden-folder version) cannot reach the file: sign in again.
      if (t && typeof t.token === 'string' && typeof t.exp === 'number' && typeof t.scope === 'string' && hasScope(t.scope)) {
        memory = { token: t.token, exp: t.exp, scope: t.scope };
      }
    } catch { /* localStorage unavailable or corrupt: treat as signed out */ }
  }
  if (memory && memory.exp <= Date.now()) saveToken(null);
  return memory;
}

function saveToken(t: StoredToken | null): void {
  memory = t;
  try {
    if (t) localStorage.setItem(TOKEN_KEY, JSON.stringify(t));
    else localStorage.removeItem(TOKEN_KEY);
  } catch { /* in-memory copy is enough */ }
}

/** Forgets the stored access token on this device (memory and localStorage), without revoking it. */
export function clearStoredToken(): void {
  saveToken(null);
}

/** True once the user chose Google sync on this device (survives token expiry). */
const signedIn = createStore<boolean>(false);
export const signedIn$: Subscribable<boolean> = signedIn;
export async function loadSignedIn(): Promise<boolean> {
  const v = (await getSetting<boolean>(SIGNED_IN_KEY)) === true;
  signedIn.set(v);
  return v;
}

/** Resolves with a valid access token, or rejects with RemoteError(401). Never opens a window. */
export async function getToken(): Promise<string> {
  const t = loadStored();
  if (!t || t.exp - 60_000 <= Date.now()) throw new RemoteError(401, 'Google sign-in required');
  return t.token;
}

/** Starts downloading the GIS script early (call when the sign-in UI appears) so the sign-in tap can open the popup immediately. */
export function preloadGoogle(): void {
  if (isGoogleConfigured()) void loadGsi().catch(() => {});
}

let gsi: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  if (oauth2()) return Promise.resolve();
  gsi ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GSI_URL;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gsi = null; s.remove(); reject(new TypeError('Failed to load Google sign-in')); };
    document.head.appendChild(s);
  });
  return gsi;
}

/**
 * Opens Google's consent/sign-in popup and stores the access token. Must run from a user gesture
 * (a tap), otherwise the popup is blocked. Also reused by the PIN reset flow.
 */
export async function signIn(): Promise<void> {
  if (!isGoogleConfigured()) throw new Error('Google client ID is not configured');
  // When GIS is already loaded (see preloadGoogle) nothing is awaited before the popup opens, keeping the tap's user gesture.
  if (!oauth2()) await loadGsi();
  const api = oauth2();
  if (!api) throw new TypeError('Google sign-in unavailable');
  const res = await new Promise<TokenResponse>((resolve, reject) => {
    api.initTokenClient({
      client_id: clientId(),
      scope: GOOGLE_SCOPE,
      callback: resolve,
      error_callback: (e) => reject(new Error(e.type ?? 'popup_failed')),
    }).requestAccessToken();
  });
  if (res.error || !res.access_token) throw new Error(res.error ?? 'no_token');
  // Google lets the user untick the Drive permission on the consent page: without it nothing can sync.
  const scope = res.scope ?? GOOGLE_SCOPE;
  if (!hasScope(scope)) { api.revoke(res.access_token); throw new Error('scope_denied'); }
  saveToken({ token: res.access_token, exp: Date.now() + Number(res.expires_in ?? 3600) * 1000, scope });
  await setSetting(SIGNED_IN_KEY, true);
  signedIn.set(true);
}

export async function signOut(): Promise<void> {
  const t = loadStored();
  saveToken(null);
  if (t) oauth2()?.revoke(t.token);
  await setSetting(SIGNED_IN_KEY, false);
  signedIn.set(false);
}
