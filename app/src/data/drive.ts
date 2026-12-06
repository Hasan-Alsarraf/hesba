import type { Snapshot } from '../core/merge';
import { RemoteError, type RemoteStore } from './sync';

export const DRIVE_FILE_NAME = 'hesba-data.json';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

/** Drive appDataFolder store: a single hidden file, hesba-data.json. Errors surface as RemoteError(status). */
export function createDriveStore(_clientId: string, getToken: () => Promise<string>): RemoteStore {
  let fileId: string | null = null;

  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await getToken();
    const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
    if (!res.ok && res.status !== 404) throw new RemoteError(res.status);
    return res;
  }

  async function findId(): Promise<string | null> {
    if (fileId) return fileId;
    const q = encodeURIComponent(`name='${DRIVE_FILE_NAME}'`);
    const res = await call(`${API}?spaces=appDataFolder&q=${q}&orderBy=createdTime&fields=files(id)`);
    if (res.status === 404) throw new RemoteError(404);
    const files = ((await res.json()) as { files?: { id: string }[] }).files ?? [];
    fileId = files[0]?.id ?? null;
    return fileId;
  }

  async function upload(id: string | null, s: Snapshot): Promise<Response> {
    const meta = id ? {} : { name: DRIVE_FILE_NAME, parents: ['appDataFolder'] };
    const body = new FormData();
    body.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    body.append('file', new Blob([JSON.stringify(s)], { type: 'application/json' }));
    return call(id ? `${UPLOAD}/${id}?uploadType=multipart` : `${UPLOAD}?uploadType=multipart`, { method: id ? 'PATCH' : 'POST', body });
  }

  return {
    reset() { fileId = null; },
    async read() {
      // A 404 on a cached id means it is stale: re-list once and only report "no file" if the fresh list is empty too.
      for (let attempt = 0; attempt < 2; attempt++) {
        const id = await findId();
        if (!id) return null;
        const res = await call(`${API}/${id}?alt=media`);
        if (res.status !== 404) return (await res.json()) as Snapshot;
        fileId = null;
      }
      return null;
    },
    async write(s) {
      let res = await upload(await findId(), s);
      if (res.status === 404) { // cached id went stale: re-list (never blindly create or reuse another id)
        fileId = null;
        res = await upload(await findId(), s);
      }
      if (!res.ok) throw new RemoteError(res.status);
      if (!fileId) fileId = ((await res.json()) as { id?: string }).id ?? null;
    },
  };
}
