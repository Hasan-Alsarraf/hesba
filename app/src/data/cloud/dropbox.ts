import type { Snapshot } from '../../core/merge';
import { RemoteError, type RemoteStore } from '../sync';
import { createRedirectAuth } from './redirectAuth';

export const DATA_FILE = 'hesba-data.json';

/**
 * Dropbox, "App folder" access: the app only ever sees Dropbox/Apps/<app name>/, where it keeps
 * one file. Scopes: files.content.read + files.content.write. token_access_type=offline gives a
 * long-lived refresh token, so the user signs in once per device.
 */
export const dropboxAuth = createRedirectAuth({
  id: 'dropbox',
  clientId: () => import.meta.env.VITE_DROPBOX_CLIENT_ID ?? '',
  authorizeUrl: 'https://www.dropbox.com/oauth2/authorize',
  tokenUrl: 'https://api.dropboxapi.com/oauth2/token',
  scope: 'files.content.read files.content.write',
  authorizeParams: { token_access_type: 'offline' },
});

const CONTENT = 'https://content.dropboxapi.com/2/files';

export function createDropboxStore(getToken: () => Promise<string>): RemoteStore {
  async function call(url: string, arg: object, body?: BodyInit): Promise<Response> {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await getToken()}`,
        'Dropbox-API-Arg': JSON.stringify(arg),
        ...(body !== undefined ? { 'Content-Type': 'application/octet-stream' } : {}),
      },
      body,
    });
    return res;
  }

  return {
    async read() {
      const res = await call(`${CONTENT}/download`, { path: `/${DATA_FILE}` });
      if (res.status === 409) {
        // 409 carries a typed error; "path/not_found" just means nothing was saved yet.
        const err = (await res.json().catch(() => ({}))) as { error_summary?: string };
        if (err.error_summary?.startsWith('path/not_found')) return null;
        throw new RemoteError(409, err.error_summary);
      }
      if (!res.ok) throw new RemoteError(res.status);
      return (await res.json()) as Snapshot;
    },
    async write(s) {
      const res = await call(`${CONTENT}/upload`, { path: `/${DATA_FILE}`, mode: 'overwrite', mute: true }, JSON.stringify(s));
      if (!res.ok) throw new RemoteError(res.status);
    },
  };
}

/** Best-effort revoke of the current token on sign-out. */
export async function revokeDropbox(): Promise<void> {
  try {
    const token = await dropboxAuth.getToken();
    await fetch('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  } catch { /* already gone or offline: forgetting it locally is enough */ }
}
