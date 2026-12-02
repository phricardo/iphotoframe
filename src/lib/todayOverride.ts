// Photo re-drawn for today ("Outra foto"). The photo is not deleted: only today's pick changes.
// Server mode: kept by the server (GET/POST /api/today), so every screen shows the new one.
// Browser mode: kept in this browser (localStorage), per folder.

export interface TodayOverride {
  /** São Paulo day, 'YYYY-MM-DD' (lib/dateFormat.ts isoDate). */
  date: string;
  /** Image chosen for that day (relative path / file name), or null = the normal daily pick. */
  name: string | null;
  /** Images re-drawn away from that day, so they do not come back. */
  skipped: string[];
}

const MAX_SKIPPED = 200;

function parse(data: unknown): TodayOverride | null {
  const o = data as Partial<TodayOverride> | null;
  if (!o || typeof o.date !== 'string') return null;
  return {
    date: o.date,
    name: typeof o.name === 'string' ? o.name : null,
    skipped: Array.isArray(o.skipped) ? o.skipped.filter((n): n is string => typeof n === 'string') : [],
  };
}

export function sameOverride(a: TodayOverride | null, b: TodayOverride | null): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.date === b.date && a.name === b.name && a.skipped.join('\n') === b.skipped.join('\n');
}

/** Adds `name` to the skipped list (no duplicates, newest last, capped). */
export function withSkipped(skipped: string[], name: string): string[] {
  const out = skipped.filter((n) => n !== name);
  out.push(name);
  return out.slice(-MAX_SKIPPED);
}

/* ---------- server ---------- */

/** What GET/POST /api/today answers: today's override plus server features. */
export interface ServerToday extends TodayOverride {
  /** the server can turn JPEG photos on disk (jpegtran installed) */
  canRotate: boolean;
  /** turned photos: name → revision, to reload them (?v=) */
  revs: Record<string, number>;
}

async function readJson(res: Response): Promise<ServerToday | null> {
  if (!res.headers.get('content-type')?.includes('application/json')) return null;
  try {
    const data = (await res.json()) as Partial<ServerToday>;
    const o = parse(data);
    if (!o) return null;
    const revs: Record<string, number> = {};
    if (data.revs && typeof data.revs === 'object') {
      Object.keys(data.revs).forEach((k) => {
        const v = (data.revs as Record<string, unknown>)[k];
        if (typeof v === 'number') revs[k] = v;
      });
    }
    return { ...o, canRotate: data.canRotate === true, revs };
  } catch {
    return null;
  }
}

/**
 * Turns a photo `degrees` clockwise on the server's disk (JPEG only).
 * Returns its new revision, or an error message for the screen.
 */
export async function postRotate(name: string, degrees: 90 | 180 | 270): Promise<{ rev: number } | { error: string }> {
  try {
    const res = await fetch('/api/rotate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, degrees }),
      cache: 'no-store',
    });
    const data = (await res.json().catch(() => null)) as { rev?: unknown; error?: unknown } | null;
    if (res.ok && data && typeof data.rev === 'number') return { rev: data.rev };
    return { error: data && typeof data.error === 'string' ? data.error : 'não foi possível girar a foto' };
  } catch {
    return { error: 'sem conexão com o servidor' };
  }
}

/** Today's state on the server, or null when unreachable. */
export async function fetchServerToday(): Promise<ServerToday | null> {
  try {
    const res = await fetch('/api/today', { cache: 'no-store' });
    return res.ok ? await readJson(res) : null;
  } catch {
    return null;
  }
}

/**
 * Stores today's new photo on the server. Returns the server's state (on 409, the day changed:
 * the server answers with the new day's state), or null when it failed.
 */
export async function postServerToday(o: TodayOverride): Promise<ServerToday | null> {
  try {
    const res = await fetch('/api/today', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(o),
      cache: 'no-store',
    });
    return res.ok || res.status === 409 ? await readJson(res) : null;
  } catch {
    return null;
  }
}

/* ---------- this browser ---------- */

const localKey = (folder: string) => `iphotoframe:today:${folder}`;

export function readLocalToday(folder: string): TodayOverride | null {
  try {
    const raw = window.localStorage.getItem(localKey(folder));
    return raw ? parse(JSON.parse(raw)) : null;
  } catch {
    return null; // private mode / blocked storage / invalid JSON
  }
}

export function writeLocalToday(folder: string, o: TodayOverride): void {
  try {
    window.localStorage.setItem(localKey(folder), JSON.stringify(o));
  } catch {
    /* not persisted: the new photo still shows until the page reloads */
  }
}
