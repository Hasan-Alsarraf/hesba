// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDropboxFiles, createDropboxStore, dropboxArg } from '../../src/data/cloud/dropbox';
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

describe('Dropbox files', () => {
  const files = createDropboxFiles(async () => 'TOK');
  const arg = (call: unknown[]) => JSON.parse((((call[1] as RequestInit).headers) as Record<string, string>)['Dropbox-API-Arg']!) as object;

  it('Dropbox-API-Arg is ASCII: Arabic names are sent as \\u escapes and still parse back', () => {
    const header = dropboxArg({ path: '/سفر - 2026-12-08.json' });
    expect(header).toMatch(/^[\x20-\x7e]+$/);
    expect(JSON.parse(header)).toEqual({ path: '/سفر - 2026-12-08.json' });
  });

  it('lists json files of the app folder across pages', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { entries: [{ '.tag': 'file', id: 'id:1', name: 'سفر - 2026-12-08.json', rev: 'r1' }, { '.tag': 'folder', id: 'id:d', name: 'x.json' }], cursor: 'C', has_more: true }))
      .mockResolvedValueOnce(json(200, { entries: [{ '.tag': 'file', id: 'id:2', name: 'pic.png', rev: 'r2' }], cursor: 'C2', has_more: false }));
    expect(await files.list()).toEqual([{ id: 'id:1', name: 'سفر - 2026-12-08.json', version: 'r1' }]);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://api.dropboxapi.com/2/files/list_folder');
    expect(JSON.parse((fetchMock.mock.calls[1]![1] as RequestInit).body as string)).toEqual({ cursor: 'C' });
  });

  it('reads by id, and treats path/not_found as gone', async () => {
    fetchMock.mockResolvedValueOnce(json(200, SNAP));
    expect(await files.read({ id: 'id:1', name: 'a.json' })).toEqual(SNAP);
    expect(fetchMock.mock.calls[0]![0]).toBe('https://content.dropboxapi.com/2/files/download');
    expect(arg(fetchMock.mock.calls[0]!)).toEqual({ path: 'id:1' });
    fetchMock.mockResolvedValueOnce(json(409, { error_summary: 'path/not_found/..' }));
    expect(await files.read({ id: 'id:1', name: 'a.json' })).toBeNull();
  });

  it('creates new files without overwriting, updates by id, renames and deletes', async () => {
    const meta = { '.tag': 'file', id: 'id:9', name: 'سفر - 2026-12-08.json', rev: 'r9' };
    fetchMock
      .mockResolvedValueOnce(json(200, meta))
      .mockResolvedValueOnce(json(200, meta))
      .mockResolvedValueOnce(json(200, { metadata: { ...meta, name: 'b.json' } }))
      .mockResolvedValueOnce(json(200, {}));
    expect(await files.create('سفر - 2026-12-08.json', '{}')).toEqual({ id: 'id:9', name: 'سفر - 2026-12-08.json', version: 'r9' });
    expect(arg(fetchMock.mock.calls[0]!)).toEqual({ path: '/سفر - 2026-12-08.json', mode: 'add', autorename: true, mute: true });
    await files.update({ id: 'id:9', name: 'x' }, '{"a":1}');
    expect(arg(fetchMock.mock.calls[1]!)).toEqual({ path: 'id:9', mode: 'overwrite', mute: true });
    expect((fetchMock.mock.calls[1]![1] as RequestInit).body).toBe('{"a":1}');
    expect(await files.rename({ id: 'id:9', name: 'x' }, 'b.json')).toMatchObject({ name: 'b.json' });
    expect(JSON.parse((fetchMock.mock.calls[2]![1] as RequestInit).body as string)).toEqual({ from_path: 'id:9', to_path: '/b.json', autorename: false });
    await files.remove({ id: 'id:9', name: 'b.json' });
    expect(fetchMock.mock.calls[3]![0]).toBe('https://api.dropboxapi.com/2/files/delete_v2');
  });

  it('an old token without files.metadata.read surfaces as 401 (sign in again)', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { error_summary: 'missing_scope/..' }));
    await expect(createDropboxStore(async () => 'TOK').read()).rejects.toMatchObject({ status: 401 });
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
