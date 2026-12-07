// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDropboxStore } from '../../src/data/cloud/dropbox';
import { createOneDriveStore } from '../../src/data/cloud/onedrive';
import { createRedirectAuth, finishRedirect, pkceChallenge, redirectUri } from '../../src/data/cloud/redirectAuth';
import type { Snapshot } from '../../src/core/merge';

const SNAP: Snapshot = { schema: 1, groups: [], members: [], expenses: [], settlements: [], exportedAt: 5 };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const auth = () => createRedirectAuth({
  id: 'dropbox',
  clientId: () => 'app-key',
  authorizeUrl: 'https://auth.example/authorize',
  tokenUrl: 'https://auth.example/token',
  scope: 'a b',
  authorizeParams: { token_access_type: 'offline' },
});

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('PKCE redirect sign-in', () => {
  it('computes the RFC 7636 S256 challenge', async () => {
    expect(await pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('signIn sends the user to the authorize URL with PKCE and a remembered state', async () => {
    const assign = vi.fn();
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, origin: 'https://site.test', assign } as Location);
    void auth().signIn('connect');
    await vi.waitFor(() => expect(assign).toHaveBeenCalled());
    const url = new URL(assign.mock.calls[0][0] as string);
    const pending = JSON.parse(localStorage.getItem('hesba.oauth.pending')!) as { state: string; verifier: string; purpose: string };
    expect(url.origin + url.pathname).toBe('https://auth.example/authorize');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: 'app-key', response_type: 'code', scope: 'a b', state: pending.state,
      code_challenge_method: 'S256', token_access_type: 'offline', redirect_uri: new URL(import.meta.env.BASE_URL, 'https://site.test').href,
    });
    expect(url.searchParams.get('code_challenge')).toBe(await pkceChallenge(pending.verifier));
    expect(pending.purpose).toBe('connect');
  });

  it('finishRedirect exchanges the code only when the state matches, and cleans the address bar', async () => {
    const a = auth();
    localStorage.setItem('hesba.oauth.pending', JSON.stringify({ provider: 'dropbox', verifier: 'v', state: 's1', purpose: 'pinReset', at: Date.now() }));
    const replace = vi.spyOn(history, 'replaceState');
    fetchMock.mockResolvedValue(json(200, { access_token: 'AT', expires_in: 14400, refresh_token: 'RT' }));
    const loc = { search: '?code=C&state=s1', pathname: '/hesba/', hash: '' } as Location;

    expect(await finishRedirect([a], loc)).toEqual({ provider: 'dropbox', purpose: 'pinReset', ok: true });
    expect(replace).toHaveBeenCalledWith(null, '', '/hesba/');
    const body = new URLSearchParams(fetchMock.mock.calls[0][1].body as URLSearchParams);
    expect(Object.fromEntries(body)).toMatchObject({ grant_type: 'authorization_code', code: 'C', code_verifier: 'v', client_id: 'app-key', redirect_uri: redirectUri() });
    expect(await a.getToken()).toBe('AT');
    expect(localStorage.getItem('hesba.oauth.pending')).toBeNull();
  });

  it('ignores an answer whose state does not match (no token request)', async () => {
    localStorage.setItem('hesba.oauth.pending', JSON.stringify({ provider: 'dropbox', verifier: 'v', state: 'mine', purpose: 'connect', at: Date.now() }));
    const loc = { search: '?code=C&state=forged', pathname: '/hesba/', hash: '' } as Location;
    expect(await finishRedirect([auth()], loc)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports a denied consent as a failed outcome', async () => {
    localStorage.setItem('hesba.oauth.pending', JSON.stringify({ provider: 'dropbox', verifier: 'v', state: 's', purpose: 'connect', at: Date.now() }));
    const loc = { search: '?error=access_denied&state=s', pathname: '/hesba/', hash: '' } as Location;
    expect(await finishRedirect([auth()], loc)).toEqual({ provider: 'dropbox', purpose: 'connect', ok: false, error: 'access_denied' });
  });

  it('refreshes an expired access token with the refresh token (once for parallel callers)', async () => {
    localStorage.setItem('hesba.token.dropbox', JSON.stringify({ access: 'old', exp: Date.now() - 1, refresh: 'RT' }));
    fetchMock.mockResolvedValue(json(200, { access_token: 'new', expires_in: 3600 }));
    const a = auth();
    expect(await Promise.all([a.getToken(), a.getToken()])).toEqual(['new', 'new']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(localStorage.getItem('hesba.token.dropbox')!)).toMatchObject({ access: 'new', refresh: 'RT' });
  });

  it('a rejected refresh token means "sign in again" (401) and forgets the session', async () => {
    localStorage.setItem('hesba.token.dropbox', JSON.stringify({ access: 'old', exp: Date.now() - 1, refresh: 'RT' }));
    fetchMock.mockResolvedValue(json(400, { error: 'invalid_grant' }));
    const a = auth();
    await expect(a.getToken()).rejects.toMatchObject({ status: 401 });
    expect(a.hasSession()).toBe(false);
  });

  it('with no session at all, getToken asks for sign-in without any network call', async () => {
    await expect(auth().getToken()).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('Dropbox store', () => {
  const store = createDropboxStore(async () => 'TOK');

  it('reads the file, and treats path/not_found as "nothing saved yet"', async () => {
    fetchMock.mockResolvedValueOnce(json(200, SNAP));
    expect(await store.read()).toEqual(SNAP);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://content.dropboxapi.com/2/files/download');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer TOK', 'Dropbox-API-Arg': '{"path":"/hesba-data.json"}' });

    fetchMock.mockResolvedValueOnce(json(409, { error_summary: 'path/not_found/..' }));
    expect(await store.read()).toBeNull();
  });

  it('writes with overwrite mode; an auth failure surfaces as 401', async () => {
    fetchMock.mockResolvedValueOnce(new Response('{}', { status: 200 }));
    await store.write(SNAP);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://content.dropboxapi.com/2/files/upload');
    expect(JSON.parse((init.headers as Record<string, string>)['Dropbox-API-Arg'])).toEqual({ path: '/hesba-data.json', mode: 'overwrite', mute: true });
    expect(init.body).toBe(JSON.stringify(SNAP));

    fetchMock.mockResolvedValueOnce(new Response('', { status: 401 }));
    await expect(store.write(SNAP)).rejects.toMatchObject({ status: 401 });
  });
});

describe('OneDrive store', () => {
  const store = createOneDriveStore(async () => 'TOK');
  const ITEM = 'https://graph.microsoft.com/v1.0/me/drive/special/approot:/hesba-data.json';

  it('reads through the pre-signed download URL; 404 means nothing saved yet', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { '@microsoft.graph.downloadUrl': 'https://dl.example/f' }))
      .mockResolvedValueOnce(json(200, SNAP));
    expect(await store.read()).toEqual(SNAP);
    expect(fetchMock.mock.calls[0][0]).toBe(ITEM);
    expect(fetchMock.mock.calls[1]).toEqual(['https://dl.example/f']);

    fetchMock.mockResolvedValueOnce(json(404, { error: { code: 'itemNotFound' } }));
    expect(await store.read()).toBeNull();
  });

  it('writes with a PUT to the app folder', async () => {
    fetchMock.mockResolvedValueOnce(json(201, {}));
    await store.write(SNAP);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${ITEM}:/content`);
    expect(init.method).toBe('PUT');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer TOK' });
  });
});

describe('active provider', () => {
  it('a device that used Google before multi-cloud keeps syncing with Google', async () => {
    vi.resetModules();
    const { setSetting } = await import('../../src/data/repo');
    const { db } = await import('../../src/data/db');
    await db.delete(); await db.open();
    await setSetting('googleSignedIn', true);
    const { loadActiveProvider } = await import('../../src/data/cloud');
    expect(await loadActiveProvider()).toBe('google');
  });
});
