import type { Snapshot } from '../core/merge';
import { RemoteError, type RemoteStore } from './sync';

export const DRIVE_FILE_NAME = 'hesba-data.json';
export const DRIVE_FOLDER_NAME = 'Hesba';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

/**
 * Google Drive store with the drive.file scope: one visible file, My Drive/Hesba/hesba-data.json,
 * that the user can see, download and import as a backup. drive.file only lets the app see files
 * it created itself, so the search below never touches the user's other files.
 * Errors surface as RemoteError(status).
 */
export function createDriveStore(_clientId: string, getToken: () => Promise<string>): RemoteStore {
  let fileId: string | null = null;

  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await getToken();
    const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
    if (!res.ok && res.status !== 404) throw new RemoteError(res.status);
    return res;
  }

  /** Oldest non-trashed match of `q` among the files this app created, or null. */
  async function findOne(q: string): Promise<string | null> {
    const res = await call(`${API}?q=${encodeURIComponent(`${q} and trashed=false`)}&spaces=drive&orderBy=createdTime&fields=files(id)`);
    if (res.status === 404) throw new RemoteError(404);
    return ((await res.json()) as { files?: { id: string }[] }).files?.[0]?.id ?? null;
  }

  async function findId(): Promise<string | null> {
    // By name only: the file is still found if the user moved it out of the folder.
    fileId ??= await findOne(`name='${DRIVE_FILE_NAME}'`);
    return fileId;
  }

  async function folderId(): Promise<string> {
    const found = await findOne(`name='${DRIVE_FOLDER_NAME}' and mimeType='${FOLDER_MIME}'`);
    if (found) return found;
    const res = await call(`${API}?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: DRIVE_FOLDER_NAME, mimeType: FOLDER_MIME }),
    });
    const id = ((await res.json()) as { id?: string }).id;
    if (!res.ok || !id) throw new RemoteError(res.status);
    return id;
  }

  async function upload(id: string | null, s: Snapshot): Promise<Response> {
    const meta = id ? {} : { name: DRIVE_FILE_NAME, parents: [await folderId()], mimeType: 'application/json' };
    const body = new FormData();
    body.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    body.append('file', new Blob([JSON.stringify(s)], { type: 'application/json' }));
    return call(id ? `${UPLOAD}/${id}?uploadType=multipart&fields=id` : `${UPLOAD}?uploadType=multipart&fields=id`, { method: id ? 'PATCH' : 'POST', body });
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
