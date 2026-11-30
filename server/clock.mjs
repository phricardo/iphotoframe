/**
 * iPhotoFrame — hora oficial do app (GET /api/time), sempre em America/Sao_Paulo.
 * O relógio e o fuso do aparelho não são confiáveis: o cliente usa esta hora.
 */
export const TIME_ZONE = 'America/Sao_Paulo';
const FALLBACK_OFFSET_MIN = -180; // UTC−3, sem horário de verão desde 2019

let formatter = null;
try {
  formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
} catch {
  formatter = null; // Node sem ICU: usa o offset fixo
}

/** Offset of São Paulo from UTC at instant `ms`, in minutes (e.g. -180). */
export function saoPauloOffsetMinutes(ms) {
  if (!formatter) return FALLBACK_OFFSET_MIN;
  try {
    const p = {};
    for (const { type, value } of formatter.formatToParts(new Date(ms))) p[type] = Number(value);
    const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second);
    return Math.round((wall - Math.floor(ms / 1000) * 1000) / 60_000);
  } catch {
    return FALLBACK_OFFSET_MIN;
  }
}

const pad2 = (n) => String(n).padStart(2, '0');

export function timePayload(ms = Date.now()) {
  const offsetMinutes = saoPauloOffsetMinutes(ms);
  const w = new Date(ms + offsetMinutes * 60_000);
  return {
    now: ms,
    timeZone: TIME_ZONE,
    offsetMinutes,
    date: `${w.getUTCFullYear()}-${pad2(w.getUTCMonth() + 1)}-${pad2(w.getUTCDate())}`,
    time: `${pad2(w.getUTCHours())}:${pad2(w.getUTCMinutes())}`,
  };
}

/** Serves /api/time. Returns false for any other route. */
export function handleTime(req, res) {
  if ((req.url ?? '').split('?')[0] !== '/api/time') return false;
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    res.end();
    return true;
  }
  const body = JSON.stringify(timePayload());
  res.writeHead(200, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(req.method === 'HEAD' ? undefined : body);
  return true;
}
