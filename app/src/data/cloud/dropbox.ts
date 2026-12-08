import { RemoteError } from '../sync';
import { createRedirectAuth } from './redirectAuth';
import { createTripFilesStore, type FileRef, type FileStore } from './tripFiles';

/**
 * Dropbox, "App folder" access: the app only ever sees Dropbox/Apps/<app name>/, where it keeps
 * one file per trip. Scopes: files.metadata.read (list the folder) + files.content.read/write.
 * token_access_type=offline gives a long-lived refresh token, so the user signs in once per device.
 * Tokens from before per-trip files lack files.metadata.read: Dropbox answers 401 missing_scope,
 * sync reports "sign in again", and the next sign-in asks for the new scope.
 */
export const dropboxAuth = createRedirectAuth({
  id: 'dropbox',
  clientId: () => import.meta.env.VITE_DROPBOX_CLIENT_ID ?? '',
  authorizeUrl: 'https://www.dropbox.com/oauth2/authorize',
  tokenUrl: 'https://api.dropboxapi.com/oauth2/token',
  scope: 'files.metadata.read files.content.read files.content.write',
  authorizeParams: { token_access_type: 'offline' },
});

const CONTENT = 'https://content.dropboxapi.com/2/files';
const RPC = 'https://api.dropboxapi.com/2/files';

/** Dropbox-API-Arg is an HTTP header, so it must be ASCII: escape everything else as \uXXXX (still valid JSON). */
export function dropboxArg(arg: object): string {
  return JSON.stringify(arg).replace(/[\u007f-￿]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

interface Entry { '.tag': string; id: string; name: string; rev?: string }
const toRef = (e: Entry): FileRef => ({ id: e.id, name: e.name, ...(e.rev ? { version: e.rev } : {}) });

async function fail(res: Response): Promise<never> {
  const err = (await res.json().catch(() => ({}))) as { error_summary?: string };
  throw new RemoteError(res.status, err.error_summary);
}

export function createDropboxFiles(getToken: () => Promise<string>): FileStore {
  async function rpc<T>(path: string, body: object): Promise<T> {
    const res = await fetch(`${RPC}/${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${await getToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return fail(res);
    return (await res.json()) as T;
  }

  async function content(path: string, arg: object, body?: string): Promise<Response> {
    return fetch(`${CONTENT}/${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await getToken()}`,
        'Dropbox-API-Arg': dropboxArg(arg),
        ...(body !== undefined ? { 'Content-Type': 'application/octet-stream' } : {}),
      },
      body,
    });
  }

  async function upload(arg: object, text: string): Promise<FileRef> {
    const res = await content('upload', { ...arg, mute: true }, text);
    if (!res.ok) return fail(res);
    return toRef((await res.json()) as Entry);
  }

  return {
    async list() {
      const out: FileRef[] = [];
      let page = await rpc<{ entries: Entry[]; cursor: string; has_more: boolean }>('list_folder', { path: '' });
      for (;;) {
        for (const e of page.entries) if (e['.tag'] === 'file' && e.name.toLowerCase().endsWith('.json')) out.push(toRef(e));
        if (!page.has_more) return out;
        page = await rpc('list_folder/continue', { cursor: page.cursor });
      }
    },
    async read(f) {
      const res = await content('download', { path: f.id });
      if (res.status === 409) {
        // 409 carries a typed error; "path/not_found" means the file went away meanwhile.
        const err = (await res.json().catch(() => ({}))) as { error_summary?: string };
        if (err.error_summary?.startsWith('path/not_found')) return null;
        throw new RemoteError(409, err.error_summary);
      }
      if (!res.ok) throw new RemoteError(res.status);
      return res.json().catch(() => null);
    },
    create: (name, text) => upload({ path: `/${name}`, mode: 'add', autorename: true }, text),
    update: (f, text) => upload({ path: f.id, mode: 'overwrite' }, text),
    async rename(f, name) {
      const r = await rpc<{ metadata: Entry }>('move_v2', { from_path: f.id, to_path: `/${name}`, autorename: false });
      return toRef(r.metadata);
    },
    async remove(f) {
      await rpc('delete_v2', { path: f.id });
    },
  };
}

export function createDropboxStore(getToken: () => Promise<string>) {
  return createTripFilesStore(createDropboxFiles(getToken));
}

/** Best-effort revoke of the current token on sign-out. */
export async function revokeDropbox(): Promise<void> {
  try {
    const token = await dropboxAuth.getToken();
    await fetch('https://api.dropboxapi.com/2/auth/token/revoke', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  } catch { /* already gone or offline: forgetting it locally is enough */ }
}
