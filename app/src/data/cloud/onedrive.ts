import type { Snapshot } from '../../core/merge';
import { RemoteError, type RemoteStore } from '../sync';
import { DATA_FILE } from './dropbox';
import { createRedirectAuth } from './redirectAuth';

/**
 * OneDrive through Microsoft Graph, "App folder" only (Files.ReadWrite.AppFolder): the app sees
 * just OneDrive/Apps/<app name>/. Works with personal Microsoft accounts and work/school accounts.
 * The app registration must list the redirect URI under the "Single-page application" platform.
 */
export const onedriveAuth = createRedirectAuth({
  id: 'onedrive',
  clientId: () => import.meta.env.VITE_ONEDRIVE_CLIENT_ID ?? '',
  authorizeUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
  tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
  scope: 'Files.ReadWrite.AppFolder offline_access',
  authorizeParams: { response_mode: 'query', prompt: 'select_account' },
  scopeOnToken: true,
});

const ITEM = `https://graph.microsoft.com/v1.0/me/drive/special/approot:/${DATA_FILE}`;

export function createOneDriveStore(getToken: () => Promise<string>): RemoteStore {
  const authed = async (url: string, init: RequestInit = {}) =>
    fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${await getToken()}` } });

  return {
    async read() {
      // Metadata first: it carries a short-lived, pre-signed download URL (no auth header needed).
      const meta = await authed(ITEM);
      if (meta.status === 404) return null;
      if (!meta.ok) throw new RemoteError(meta.status);
      const url = ((await meta.json()) as { '@microsoft.graph.downloadUrl'?: string })['@microsoft.graph.downloadUrl'];
      if (!url) throw new RemoteError(502, 'no download url');
      const res = await fetch(url);
      if (!res.ok) throw new RemoteError(res.status);
      return (await res.json()) as Snapshot;
    },
    async write(s) {
      const res = await authed(`${ITEM}:/content`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(s),
      });
      if (!res.ok) throw new RemoteError(res.status);
    },
  };
}
