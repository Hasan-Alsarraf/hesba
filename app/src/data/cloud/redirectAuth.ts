import { RemoteError } from '../sync';

/**
 * OAuth 2.0 authorization code + PKCE with a full-page redirect, for public clients with no secret
 * (Dropbox, Microsoft). The page leaves for the provider's sign-in and comes back to the app's base
 * URL with ?code=…&state=…; finishRedirect() then swaps the code for tokens.
 *
 * Tokens (access + refresh) live in localStorage, like the Google token: iOS clears sessionStorage
 * when it kills the home-screen app.
 */

export type ProviderId = 'google' | 'dropbox' | 'onedrive';
export type AuthPurpose = 'connect' | 'pinReset';

export interface RedirectAuthConfig {
  id: Exclude<ProviderId, 'google'>;
  clientId: () => string;
  authorizeUrl: string;
  tokenUrl: string;
  scope: string;
  /** Extra query parameters for the authorize URL. */
  authorizeParams?: Record<string, string>;
  /** Send `scope` with token requests too (Microsoft wants it). */
  scopeOnToken?: boolean;
}

interface StoredTokens { access: string; exp: number; refresh?: string }
interface Pending { provider: string; verifier: string; state: string; purpose: AuthPurpose; at: number }

const PENDING_KEY = 'hesba.oauth.pending';
const PENDING_TTL = 30 * 60_000;
const tokenKey = (id: string) => `hesba.token.${id}`;

export const redirectUri = (): string => new URL(import.meta.env.BASE_URL || '/', location.origin).href;

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function randomString(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
export async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(digest));
}

function readJson<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null; } catch { return null; }
}
function writeJson(key: string, v: unknown): void {
  try {
    if (v === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(v));
  } catch { /* storage unavailable */ }
}

interface TokenResponse { access_token?: string; expires_in?: number | string; refresh_token?: string; error?: string }

export function createRedirectAuth(cfg: RedirectAuthConfig) {
  let refreshing: Promise<string> | null = null;

  const load = (): StoredTokens | null => {
    const t = readJson<Partial<StoredTokens>>(tokenKey(cfg.id));
    return t && typeof t.access === 'string' && typeof t.exp === 'number' ? (t as StoredTokens) : null;
  };
  const save = (t: StoredTokens | null) => writeJson(tokenKey(cfg.id), t);

  async function tokenRequest(params: Record<string, string>): Promise<TokenResponse & { status: number }> {
    const body = new URLSearchParams({ client_id: cfg.clientId(), ...params });
    if (cfg.scopeOnToken) body.set('scope', cfg.scope);
    const res = await fetch(cfg.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const json = (await res.json().catch(() => ({}))) as TokenResponse;
    return { ...json, status: res.status };
  }

  function store(r: TokenResponse, keepRefresh?: string): string {
    if (!r.access_token) throw new RemoteError(401, r.error ?? 'no_token');
    save({
      access: r.access_token,
      exp: Date.now() + Number(r.expires_in ?? 3600) * 1000,
      refresh: r.refresh_token ?? keepRefresh,
    });
    return r.access_token;
  }

  return {
    id: cfg.id,
    configured: (): boolean => Boolean(cfg.clientId()),

    /** Leaves the page for the provider's sign-in. Must run from a tap. Never resolves (the page navigates). */
    async signIn(purpose: AuthPurpose = 'connect'): Promise<void> {
      const verifier = randomString(48);
      const state = randomString(16);
      writeJson(PENDING_KEY, { provider: cfg.id, verifier, state, purpose, at: Date.now() } satisfies Pending);
      const url = new URL(cfg.authorizeUrl);
      const q = url.searchParams;
      q.set('client_id', cfg.clientId());
      q.set('response_type', 'code');
      q.set('redirect_uri', redirectUri());
      q.set('scope', cfg.scope);
      q.set('state', state);
      q.set('code_challenge', await pkceChallenge(verifier));
      q.set('code_challenge_method', 'S256');
      for (const [k, v] of Object.entries(cfg.authorizeParams ?? {})) q.set(k, v);
      location.assign(url.href);
      await new Promise<never>(() => {});
    },

    /** Swaps an authorization code for tokens (called by finishRedirect). */
    async exchange(code: string, verifier: string): Promise<void> {
      const r = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), code_verifier: verifier });
      if (r.status >= 400) throw new RemoteError(r.status, r.error);
      store(r);
    },

    /** A valid access token, refreshed when needed. RemoteError(401) when the user must sign in again. */
    async getToken(): Promise<string> {
      const t = load();
      if (!t) throw new RemoteError(401, 'sign-in required');
      if (t.exp - 60_000 > Date.now()) return t.access;
      if (!t.refresh) { save(null); throw new RemoteError(401, 'session expired'); }
      refreshing ??= (async () => {
        try {
          const r = await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh! });
          if (r.status === 400 || r.status === 401) { save(null); throw new RemoteError(401, r.error ?? 'refresh rejected'); }
          if (r.status >= 400) throw new RemoteError(r.status, r.error);
          return store(r, t.refresh);
        } finally {
          refreshing = null;
        }
      })();
      return refreshing;
    },

    hasSession: (): boolean => load() !== null,
    clear: (): void => save(null),
  };
}

export type RedirectAuth = ReturnType<typeof createRedirectAuth>;

export interface RedirectOutcome { provider: ProviderId; purpose: AuthPurpose; ok: boolean; error?: string }

/**
 * On app start: if the URL carries an OAuth answer that matches the pending sign-in, finish it.
 * Always removes ?code/?state/?error from the address bar. Returns null when there was nothing to do.
 */
export async function finishRedirect(auths: RedirectAuth[], loc: Location = location): Promise<RedirectOutcome | null> {
  const params = new URLSearchParams(loc.search);
  const code = params.get('code');
  const state = params.get('state');
  const error = params.get('error');
  if (!code && !error) return null;
  history.replaceState(null, '', loc.pathname + loc.hash);

  const pending = readJson<Pending>(PENDING_KEY);
  writeJson(PENDING_KEY, null);
  if (!pending || pending.state !== state || Date.now() - pending.at > PENDING_TTL) return null;
  const auth = auths.find((a) => a.id === pending.provider);
  if (!auth) return null;
  const base = { provider: auth.id, purpose: pending.purpose } as const;
  if (error || !code) return { ...base, ok: false, error: error ?? 'no_code' };
  try {
    await auth.exchange(code, pending.verifier);
    return { ...base, ok: true };
  } catch (e) {
    return { ...base, ok: false, error: e instanceof Error ? e.message : 'exchange_failed' };
  }
}
