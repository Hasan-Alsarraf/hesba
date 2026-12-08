import { mergeSnapshots, type Snapshot } from '../../core/merge';
import type { Base, Group } from '../../core/types';
import { isValidSnapshot, RemoteError, type RemoteStore } from '../sync';

/** A file in the app's cloud folder. `version` changes whenever the content does (Drive version, Dropbox rev). */
export interface FileRef { id: string; name: string; version?: string }

/** The few file operations a cloud service must offer; everything about trips lives above it. */
export interface FileStore {
  /** The app's .json files (only those it may see). */
  list(): Promise<FileRef[]>;
  /** Parsed JSON, or null when the file is gone. */
  read(f: FileRef): Promise<unknown>;
  create(name: string, text: string): Promise<FileRef>;
  update(f: FileRef, text: string): Promise<FileRef>;
  /** Resolves with the renamed file; rejects if the name is taken (the caller keeps the old name). */
  rename(f: FileRef, name: string): Promise<FileRef>;
  remove(f: FileRef): Promise<void>;
}

/** The single all-in-one file of earlier versions: read once, then replaced by the per-trip files. */
export const LEGACY_FILE = 'hesba-data.json';
/** Deleted trips (and their records) stay here so other devices learn they were deleted. */
export const DELETED_FILE = 'hesba-deleted.json';

const pad = (n: number) => String(n).padStart(2, '0');
const dateOf = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** "<trip name> - <creation date>.json", with characters no cloud or OS accepts in names removed. */
export function tripFileName(g: Pick<Group, 'name' | 'createdAt'>): string {
  // eslint-disable-next-line no-control-regex
  const clean = g.name.replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 60).trim();
  return `${clean || 'Hesba'} - ${dateOf(g.createdAt)}.json`;
}

interface Part { key: string; name: string; snapshot: Snapshot }

const latest = (rs: Base[]) => rs.reduce((m, r) => Math.max(m, r.updatedAt), 0);

/** Splits one snapshot into a file per live trip, plus one file for deleted trips and stray records. */
export function splitByTrip(s: Snapshot): Part[] {
  const live = s.groups.filter((g) => !g.deleted).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const liveIds = new Set(live.map((g) => g.id));
  const pick = (groupIds: Set<string> | null) => {
    const inGroup = (r: { groupId: string }) => (groupIds ? groupIds.has(r.groupId) : !liveIds.has(r.groupId));
    const groups = groupIds ? s.groups.filter((g) => groupIds.has(g.id)) : s.groups.filter((g) => g.deleted);
    const members = s.members.filter(inGroup);
    const expenses = s.expenses.filter(inGroup);
    const settlements = s.settlements.filter(inGroup);
    // exportedAt from the data itself, so an unchanged trip gives the same text and is not uploaded again.
    const exportedAt = latest([...groups, ...members, ...expenses, ...settlements]);
    return { schema: 1 as const, groups, members, expenses, settlements, exportedAt };
  };

  const used = new Set([LEGACY_FILE, DELETED_FILE]);
  const parts: Part[] = live.map((g) => {
    let name = tripFileName(g);
    for (let i = 2; used.has(name.toLowerCase()); i++) name = tripFileName(g).replace(/\.json$/, ` (${i}).json`);
    used.add(name.toLowerCase());
    return { key: g.id, name, snapshot: pick(new Set([g.id])) };
  });
  const rest = pick(null);
  if (rest.groups.length + rest.members.length + rest.expenses.length + rest.settlements.length > 0) {
    parts.push({ key: DELETED_FILE, name: DELETED_FILE, snapshot: rest });
  }
  return parts;
}

interface Known { ref: FileRef; snapshot: Snapshot; text: string }

/** The file was removed by hand since we last looked (Drive 404, Dropbox 409 path/not_found). */
const isGone = (e: unknown) => e instanceof RemoteError && (e.status === 404 || (e.status === 409 && /not_found/.test(e.message)));

/**
 * A RemoteStore that keeps one readable file per trip, named after the trip and the day it was
 * created (e.g. "سفر - 2026-12-08.json"), each a complete backup that "Import backup" accepts.
 * Files are matched to trips by their content (the trip id inside), never by name, so renaming a
 * trip renames its file and a renamed file is still found.
 */
export function createTripFilesStore(fs: FileStore): RemoteStore {
  /** What the cloud folder held at the last read/write, by file id. null = unknown (read first). */
  let known: Map<string, Known> | null = null;

  async function read(): Promise<Snapshot | null> {
    const refs = await fs.list();
    const next = new Map<string, Known>();
    await Promise.all(refs.map(async (ref) => {
      const prev = known?.get(ref.id);
      if (prev && ref.version !== undefined && prev.ref.version === ref.version) {
        next.set(ref.id, { ...prev, ref });
        return;
      }
      const data = await fs.read(ref);
      if (isValidSnapshot(data)) next.set(ref.id, { ref, snapshot: data, text: JSON.stringify(data) });
      // Anything else in the folder is not ours: leave it alone.
    }));
    known = next;
    const all = [...next.values()].map((k) => k.snapshot);
    return all.length ? all.reduce(mergeSnapshots) : null;
  }

  async function write(s: Snapshot): Promise<void> {
    if (!known) await read();
    const files = [...known!.values()];
    // Which existing file holds each trip: one that holds exactly that trip (oldest first wins).
    const byKey = new Map<string, Known>();
    for (const k of files) {
      const key = k.ref.name === DELETED_FILE ? DELETED_FILE
        : k.ref.name !== LEGACY_FILE && k.snapshot.groups.length === 1 ? k.snapshot.groups[0]!.id : null;
      if (key && !byKey.has(key)) byKey.set(key, k);
    }

    const kept = new Set<string>();
    const next = new Map<string, Known>();
    for (const part of splitByTrip(s)) {
      const text = JSON.stringify(part.snapshot);
      const cur = byKey.get(part.key);
      let ref: FileRef;
      if (!cur) {
        ref = await fs.create(part.name, text);
      } else {
        ref = cur.ref;
        if (ref.name !== part.name) ref = await fs.rename(ref, part.name).catch(() => ref);
        if (cur.text !== text) {
          const r = ref;
          ref = await fs.update(r, text).catch((e: unknown) => (isGone(e) ? fs.create(part.name, text) : Promise.reject(e)));
        }
        kept.add(cur.ref.id);
      }
      next.set(ref.id, { ref, snapshot: part.snapshot, text });
    }
    // Only after every trip is safely written: drop files that no longer hold a live trip
    // (the old all-in-one file, files of deleted trips, duplicates).
    for (const k of files) if (!kept.has(k.ref.id)) await fs.remove(k.ref);
    known = next;
  }

  return { read, write, reset() { known = null; } };
}
