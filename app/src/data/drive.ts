import { createTripFilesStore, type FileRef, type FileStore } from './cloud/tripFiles';
import { RemoteError, type RemoteStore } from './sync';

export const DRIVE_FOLDER_NAME = 'Hesba';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
const FIELDS = 'id,name,version';

interface DriveFile { id: string; name: string; version?: string }
const toRef = (f: DriveFile): FileRef => ({ id: f.id, name: f.name, version: f.version });

/**
 * Google Drive with the drive.file scope: the app sees only files it created itself, kept in a
 * visible folder My Drive/Hesba. Errors surface as RemoteError(status).
 */
export function createDriveFiles(getToken: () => Promise<string>): FileStore {
  async function call(url: string, init: RequestInit = {}): Promise<Response> {
    const token = await getToken();
    const res = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
    if (!res.ok && res.status !== 404) throw new RemoteError(res.status);
    return res;
  }
  const json = async <T>(res: Response): Promise<T> => {
    if (!res.ok) throw new RemoteError(res.status);
    return (await res.json()) as T;
  };
  const sendJson = (method: string, body: unknown): RequestInit =>
    ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  /** Looked up on every create (rare), so a folder the user deleted or trashed is simply made again. */
  async function folderId(): Promise<string> {
    const q = encodeURIComponent(`name='${DRIVE_FOLDER_NAME}' and mimeType='${FOLDER_MIME}' and trashed=false`);
    const found = (await json<{ files?: DriveFile[] }>(await call(`${API}?q=${q}&spaces=drive&orderBy=createdTime&fields=files(id)`))).files?.[0];
    return found?.id ?? (await json<DriveFile>(await call(`${API}?fields=id`, sendJson('POST', { name: DRIVE_FOLDER_NAME, mimeType: FOLDER_MIME })))).id;
  }

  return {
    async list() {
      // Every non-trashed file this app created, wherever the user moved it.
      const q = encodeURIComponent(`mimeType!='${FOLDER_MIME}' and trashed=false`);
      const out: FileRef[] = [];
      let page = '';
      do {
        const r = await json<{ files?: DriveFile[]; nextPageToken?: string }>(
          await call(`${API}?q=${q}&spaces=drive&orderBy=createdTime&pageSize=1000&fields=nextPageToken,files(${FIELDS})${page}`));
        out.push(...(r.files ?? []).filter((f) => f.name.toLowerCase().endsWith('.json')).map(toRef));
        page = r.nextPageToken ? `&pageToken=${encodeURIComponent(r.nextPageToken)}` : '';
      } while (page);
      return out;
    },
    async read(f) {
      const res = await call(`${API}/${f.id}?alt=media`);
      if (res.status === 404) return null;
      return res.json().catch(() => null);
    },
    async create(name, text) {
      const body = new FormData();
      body.append('metadata', new Blob([JSON.stringify({ name, parents: [await folderId()], mimeType: 'application/json' })], { type: 'application/json' }));
      body.append('file', new Blob([text], { type: 'application/json' }));
      return toRef(await json<DriveFile>(await call(`${UPLOAD}?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', body })));
    },
    async update(f, text) {
      return toRef(await json<DriveFile>(await call(`${UPLOAD}/${f.id}?uploadType=media&fields=${FIELDS}`,
        { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: text })));
    },
    async rename(f, name) {
      return toRef(await json<DriveFile>(await call(`${API}/${f.id}?fields=${FIELDS}`, sendJson('PATCH', { name }))));
    },
    async remove(f) {
      // To the Drive trash, not gone for good: the user can still restore it for 30 days.
      await call(`${API}/${f.id}`, sendJson('PATCH', { trashed: true }));
    },
  };
}

export function createDriveStore(_clientId: string, getToken: () => Promise<string>): RemoteStore {
  return createTripFilesStore(createDriveFiles(getToken));
}
