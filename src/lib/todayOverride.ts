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

async function readJson(res: Response): Promise<TodayOverride | null> {
  if (!res.headers.get('content-type')?.includes('application/json')) return null;
  try {
    return parse(await res.json());
  } catch {
    return null;
  }
}

/** Today's state on the server, or null when unreachable. */
export async function fetchServerToday(): Promise<TodayOverride | null> {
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
export async function postServerToday(o: TodayOverride): Promise<TodayOverride | null> {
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
