const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;

export interface ImageEntry {
  name: string;
  /** Direct URL (server mode). When set, it is used instead of `getFile`. */
  url?: string;
  getFile: () => Promise<File>;
}

export interface ImageFolder {
  name: string;
  images: ImageEntry[];
  /** Folder configured on the server: not changeable from the browser. */
  fixed?: boolean;
}

/* ---------- Server mode (server/index.mjs) ---------- */

interface ServerLibrary {
  name: string;
  images: string[];
}

const photoUrl = (rel: string) => `/photos/${rel.split('/').map(encodeURIComponent).join('/')}`;

/** Folder served by the bundled Node server, or null when the app runs without it. */
export async function loadServerFolder(): Promise<ImageFolder | null> {
  for (let attempt = 0; attempt < 10; attempt++) {
    let res: Response;
    try {
      res = await fetch('/api/photos', { cache: 'no-cache' });
    } catch {
      return null;
    }
    // 503 = server is still scanning the disk.
    if (res.status === 503) {
      await new Promise((r) => setTimeout(r, 3000));
      continue;
    }
    if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return null;
    try {
      const lib = (await res.json()) as ServerLibrary;
      if (!Array.isArray(lib.images)) return null;
      return {
        name: lib.name,
        fixed: true,
        images: lib.images.map((rel) => {
          const url = photoUrl(rel);
          return {
            name: rel,
            url,
            getFile: async () => {
              const blob = await (await fetch(url)).blob();
              return new File([blob], rel, { type: blob.type });
            },
          };
        }),
      };
    } catch {
      return null;
    }
  }
  return null;
}

// Safari 9 (iPad 2) has no Intl: fall back to plain string order instead of crashing at load.
const compareNames: (a: string, b: string) => number =
  typeof Intl !== 'undefined' && Intl.Collator
    ? new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' }).compare
    : (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const byName = (a: ImageEntry, b: ImageEntry) => compareNames(a.name, b.name);

export const supportsDirectoryPicker = (): boolean =>
  typeof window !== 'undefined' && typeof window.showDirectoryPicker === 'function';

/* ---------- IndexedDB persistence of the directory handle ---------- */

const DB_NAME = 'iphotoframe';
const STORE = 'handles';
const KEY = 'folder';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result as T);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function saveHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  try {
    await idb('readwrite', (s) => s.put(handle, KEY));
  } catch {
    /* storage may be blocked — app still works for this session */
  }
}

export async function loadHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return (await idb<FileSystemDirectoryHandle | undefined>('readonly', (s) => s.get(KEY))) ?? null;
  } catch {
    return null;
  }
}

export async function clearHandle(): Promise<void> {
  try {
    await idb('readwrite', (s) => s.delete(KEY));
  } catch {
    /* ignore */
  }
}

/* ---------- Reading folders ---------- */

export async function hasPermission(handle: FileSystemDirectoryHandle, request = false): Promise<boolean> {
  const opts = { mode: 'read' as const };
  if ((await handle.queryPermission?.(opts)) === 'granted') return true;
  if (request) return (await handle.requestPermission?.(opts)) === 'granted';
  return false;
}

export async function readDirectoryHandle(handle: FileSystemDirectoryHandle): Promise<ImageFolder> {
  const images: ImageEntry[] = [];
  for await (const entry of handle.values()) {
    if (entry.kind === 'file' && IMAGE_EXT.test(entry.name)) {
      const fileHandle = entry as FileSystemFileHandle;
      images.push({ name: entry.name, getFile: () => fileHandle.getFile() });
    }
  }
  images.sort(byName);
  return { name: handle.name, images };
}

export async function pickDirectory(): Promise<{ handle: FileSystemDirectoryHandle; folder: ImageFolder }> {
  const handle = await window.showDirectoryPicker!({ id: 'iphotoframe', mode: 'read' });
  const folder = await readDirectoryHandle(handle);
  await saveHandle(handle);
  return { handle, folder };
}

/** Fallback for browsers without showDirectoryPicker (`<input webkitdirectory>`). */
export function folderFromFileList(list: FileList): ImageFolder {
  const files = Array.from(list).filter((f) => IMAGE_EXT.test(f.name));
  const first = files[0] as (File & { webkitRelativePath?: string }) | undefined;
  const name = first?.webkitRelativePath?.split('/')[0] || 'Pasta';
  const images = files.map<ImageEntry>((f) => ({
    name: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name,
    getFile: async () => f,
  }));
  images.sort(byName);
  return { name, images };
}
