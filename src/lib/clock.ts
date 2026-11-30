// App clock: the device's clock and time zone are not trusted. The time comes from the
// server (GET /api/time) and is always shown in São Paulo time. Without the server
// (static hosting), it falls back to the device instant converted to UTC−3.
//
// `saoPauloNow()` returns a "wall-clock Date": its UTC getters (getUTCHours, getUTCDate…)
// read as São Paulo local time, whatever the device time zone is. No Intl needed (Safari 9).

const MINUTE_MS = 60_000;

/** server clock − device clock, in ms. */
let skewMs = 0;
/** São Paulo offset from UTC (no DST since 2019; the server keeps it right if that changes). */
let offsetMinutes = -180;
let inflight: Promise<void> | null = null;

interface TimeResponse {
  now: number;
  offsetMinutes: number;
}

/** Current instant (epoch ms) corrected by the server clock. */
export function nowMs(): number {
  return Date.now() + skewMs;
}

/** São Paulo wall-clock Date: read it with the getUTC* methods. */
export function saoPauloNow(): Date {
  return new Date(nowMs() + offsetMinutes * MINUTE_MS);
}

/** Fetches the server clock. Failures keep the previous values. */
export function syncClock(): Promise<void> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const t0 = Date.now();
      const res = await fetch('/api/time', { cache: 'no-store' });
      const t1 = Date.now();
      if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) return;
      const data = (await res.json()) as TimeResponse;
      if (typeof data.now !== 'number' || !isFinite(data.now)) return;
      skewMs = data.now + (t1 - t0) / 2 - t1;
      if (typeof data.offsetMinutes === 'number' && isFinite(data.offsetMinutes)) {
        offsetMinutes = data.offsetMinutes;
      }
    } catch {
      // No server: keep device instant + São Paulo offset.
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
