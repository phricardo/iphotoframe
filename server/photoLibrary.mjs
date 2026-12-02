/**
 * iPhotoFrame — biblioteca de fotos (varredura do disco + rotas /api/photos, /api/today e /photos/*).
 *
 * Usada pelo servidor de produção (server/index.mjs) e, no desenvolvimento,
 * pelo plugin do Vite (photoApi), para que `npm run dev` também tenha o modo servidor.
 */
import { createReadStream } from 'node:fs';
import { mkdir, opendir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { handleTime, timePayload } from './clock.mjs';
import { findJpegtran, JPEG_EXT, rotateJpeg } from './jpegRotate.mjs';

export const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
const IGNORED_DIRS = new Set(['lost+found', '$RECYCLE.BIN', 'System Volume Information', 'node_modules']);

export const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.woff2': 'font/woff2',
};

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

/* ---------------- http helpers ---------------- */

/** Resolves `rel` inside `base`, or null if it escapes it. */
export function safeJoin(base, rel) {
  const full = path.resolve(base, '.' + path.sep + rel);
  return full === base || full.startsWith(base + path.sep) ? full : null;
}

export async function sendFile(req, res, file, cacheControl) {
  let info;
  try {
    info = await stat(file);
    if (!info.isFile()) throw new Error('not a file');
  } catch {
    return false;
  }
  // ctime too: a turned photo keeps its mtime (and maybe its size), but its ctime always changes.
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}-${Math.floor(info.ctimeMs).toString(16)}"`;
  const headers = {
    'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Cache-Control': cacheControl,
    'Last-Modified': info.mtime.toUTCString(),
    ETag: etag,
  };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    res.end();
    return true;
  }
  res.writeHead(200, { ...headers, 'Content-Length': info.size });
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }
  createReadStream(file)
    .on('error', () => res.destroy())
    .pipe(res);
  return true;
}

export function notFound(res, code = 404) {
  res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(code === 403 ? 'Proibido' : code === 400 ? 'Requisição inválida' : 'Não encontrado');
}

/** Reads a small request body as text; rejects when it is bigger than `limit` bytes. */
export function readBody(req, limit = 8192) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJsonBody(req, res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(req.method === 'HEAD' ? undefined : body);
}

/** Decoded pathname of the request, or null if it is malformed. */
export function requestPath(req) {
  try {
    return decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  } catch {
    return null;
  }
}

/* ---------------- library ---------------- */

/**
 * Turns PHOTOS_EXCLUDE / --exclude into a case-insensitive RegExp.
 * Empty → undefined; invalid → warning and undefined (nothing is excluded).
 */
export function parseExclude(value, warn = console.warn) {
  const src = value?.trim();
  if (!src) return undefined;
  try {
    return new RegExp(src, 'i');
  } catch (e) {
    warn(`[fotos] PHOTOS_EXCLUDE inválido, ignorado: ${e.message}`);
    return undefined;
  }
}

/** Most photos remembered as "skipped today" (re-drawn away from). */
const MAX_SKIPPED = 200;
/** Most turned photos remembered (so every screen reloads them). */
const MAX_REVS = 200;

/**
 * @param {{ root: string, rescanMinutes?: number, exclude?: RegExp, stateFile?: string, jpegtran?: string | null, log?: (msg: string) => void, warn?: (msg: string) => void }} options
 *   `exclude` is tested against the path relative to `root`, with `/` separators (folders and files).
 *   `stateFile` keeps today's re-drawn photo (POST /api/today) across restarts; without it, only in memory.
 *   `jpegtran` (see findJpegtran) enables POST /api/rotate; null turns it off.
 */
export function createPhotoLibrary({ root, rescanMinutes = 30, exclude, stateFile, jpegtran = null, log = console.log, warn = console.warn }) {
  const ROOT = path.resolve(root);
  let library = { name: path.basename(ROOT) || ROOT, count: 0, images: [] };
  let imageSet = new Set();
  /** Photo re-drawn for a day: { date: 'YYYY-MM-DD' (São Paulo), name, skipped }. */
  let today = null;
  /** Turned photos: name → revision, appended as ?v= by the clients to reload them. */
  const revs = new Map();
  const rotating = new Set();
  /** Open GET /api/events streams: every screen showing the app. */
  const clients = new Set();
  let heartbeat = null;
  let libraryJson = null;
  let libraryGz = null;
  let scanning = false;
  let timer = null;

  async function walk(dir, rel, out) {
    let handle;
    try {
      handle = await opendir(dir);
    } catch (err) {
      warn(`[scan] não consegui ler ${dir}: ${err.code ?? err.message}`);
      return;
    }
    for await (const entry of handle) {
      const name = entry.name;
      if (name.startsWith('.') || IGNORED_DIRS.has(name)) continue;
      const relPath = rel ? `${rel}/${name}` : name;
      if (exclude?.test(relPath)) continue;
      if (entry.isDirectory()) await walk(path.join(dir, name), relPath, out);
      else if (entry.isFile() && IMAGE_EXT.test(name)) out.push(relPath);
    }
  }

  async function scan() {
    if (scanning) return;
    scanning = true;
    const started = Date.now();
    try {
      const images = [];
      await walk(ROOT, '', images);
      images.sort(collator.compare);
      library = { name: path.basename(ROOT) || ROOT, count: images.length, images };
      imageSet = new Set(images);
      libraryJson = Buffer.from(JSON.stringify(library));
      libraryGz = gzipSync(libraryJson);
      log(`[scan] ${images.length} fotos em ${ROOT} (${Date.now() - started} ms)`);
      broadcast(); // a re-drawn or turned photo may be gone
    } finally {
      scanning = false;
    }
  }

  function sendJson(req, res) {
    if (!libraryJson) {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Retry-After': '5' });
      res.end('{"error":"scanning"}');
      return;
    }
    const gzip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
    const body = gzip ? libraryGz : libraryJson;
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-cache',
      'Content-Length': body.length,
      ...(gzip ? { 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding' } : {}),
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  }

  /* ---- today's re-drawn photo ---- */

  async function loadToday() {
    if (!stateFile) return;
    try {
      const data = JSON.parse(await readFile(stateFile, 'utf8'));
      if (data && typeof data.date === 'string' && typeof data.name === 'string') {
        today = { date: data.date, name: data.name, skipped: Array.isArray(data.skipped) ? data.skipped : [] };
      }
    } catch {
      today = null; // missing or invalid file: no re-draw
    }
  }

  async function saveToday() {
    if (!stateFile) return;
    try {
      await mkdir(path.dirname(stateFile), { recursive: true });
      const tmp = `${stateFile}.tmp`;
      await writeFile(tmp, JSON.stringify(today));
      await rename(tmp, stateFile);
    } catch (e) {
      warn(`[hoje] não consegui gravar ${stateFile}: ${e.code ?? e.message}`);
    }
  }

  /** Today's state: the re-drawn photo when it is from today and still in the library. */
  function currentToday() {
    const date = timePayload().date;
    const extra = { canRotate: !!jpegtran, revs: Object.fromEntries(revs) };
    if (today && today.date === date && imageSet.has(today.name)) {
      return { date, name: today.name, skipped: today.skipped.filter((n) => imageSet.has(n)), ...extra };
    }
    return { date, name: null, skipped: [], ...extra };
  }

  /* ---- real time: Server-Sent Events (EventSource works on Safari 9 / iPad 2) ---- */

  /** Sends today's state to every open screen. */
  function broadcast() {
    if (!clients.size) return;
    const msg = `data: ${JSON.stringify(currentToday())}\n\n`;
    for (const res of clients) res.write(msg);
  }

  function handleEvents(req, res) {
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' });
      return res.end();
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no', // no buffering behind nginx
    });
    // Reconnect after 3 s when the connection drops; the current state goes out right away.
    res.write(`retry: 3000\ndata: ${JSON.stringify(currentToday())}\n\n`);
    clients.add(res);
    req.socket.setKeepAlive?.(true);
    const drop = () => clients.delete(res);
    req.on('close', drop);
    res.on('error', drop);
    if (!heartbeat) {
      // Comment lines keep proxies and sleeping Safari from closing an idle stream.
      heartbeat = setInterval(() => {
        for (const c of clients) c.write(': ping\n\n');
      }, 25_000);
      heartbeat.unref();
    }
  }

  /* ---- turn a photo (fixed on disk) ---- */

  async function handleRotate(req, res) {
    if (req.method !== 'POST') {
      res.writeHead(405, { Allow: 'POST' });
      return res.end();
    }
    if (!jpegtran) return sendJsonBody(req, res, 501, { error: 'jpegtran não instalado (pacote libjpeg-turbo-progs)' });
    let data;
    try {
      data = JSON.parse(await readBody(req));
    } catch {
      return sendJsonBody(req, res, 400, { error: 'invalid body' });
    }
    const name = data?.name;
    const degrees = data?.degrees;
    if (typeof name !== 'string' || !imageSet.has(name)) return sendJsonBody(req, res, 400, { error: 'unknown photo' });
    if (!JPEG_EXT.test(name)) return sendJsonBody(req, res, 400, { error: 'só fotos JPEG podem ser giradas' });
    if (degrees !== 90 && degrees !== 180 && degrees !== 270) return sendJsonBody(req, res, 400, { error: 'invalid degrees' });
    const file = safeJoin(ROOT, name);
    if (!file) return sendJsonBody(req, res, 400, { error: 'unknown photo' });
    if (rotating.has(name)) return sendJsonBody(req, res, 409, { error: 'already rotating' });

    rotating.add(name);
    try {
      await rotateJpeg(file, degrees, jpegtran);
    } catch (e) {
      const denied = e.code === 'EACCES' || e.code === 'EPERM' || e.code === 'EROFS';
      warn(`[girar] ${name}: ${e.code ?? e.message}`);
      return sendJsonBody(req, res, denied ? 403 : 500, {
        error: denied ? 'sem permissão para gravar no HD' : 'não foi possível girar a foto',
      });
    } finally {
      rotating.delete(name);
    }
    const rev = Date.now();
    revs.delete(name);
    revs.set(name, rev);
    while (revs.size > MAX_REVS) revs.delete(revs.keys().next().value);
    log(`[girar] ${name} (${degrees}°)`);
    sendJsonBody(req, res, 200, { name, rev });
    broadcast();
  }

  async function handleToday(req, res) {
    if (req.method === 'GET' || req.method === 'HEAD') return sendJsonBody(req, res, 200, currentToday());
    if (req.method !== 'POST') {
      res.writeHead(405, { Allow: 'GET, HEAD, POST' });
      return res.end();
    }
    let data;
    try {
      data = JSON.parse(await readBody(req));
    } catch {
      return sendJsonBody(req, res, 400, { error: 'invalid body' });
    }
    const date = timePayload().date;
    if (!data || data.date !== date) return sendJsonBody(req, res, 409, { error: 'not today', ...currentToday() });
    if (typeof data.name !== 'string' || !imageSet.has(data.name)) {
      return sendJsonBody(req, res, 400, { error: 'unknown photo' });
    }
    const skipped = (Array.isArray(data.skipped) ? data.skipped : [])
      .filter((n) => typeof n === 'string' && imageSet.has(n) && n !== data.name)
      .slice(-MAX_SKIPPED);
    today = { date, name: data.name, skipped };
    await saveToday();
    log(`[hoje] foto sorteada de novo: ${data.name}`);
    sendJsonBody(req, res, 200, currentToday());
    broadcast();
  }

  /** Serves /api/photos, /api/today, /api/rotate, /api/events and /photos/*. Returns false for any other route. */
  async function handle(req, res) {
    const pathname = requestPath(req);
    if (pathname === null) return false;
    if (pathname === '/api/events') {
      handleEvents(req, res);
      return true;
    }
    if (pathname === '/api/today') {
      await handleToday(req, res);
      return true;
    }
    if (pathname === '/api/rotate') {
      await handleRotate(req, res);
      return true;
    }
    const isApi = pathname === '/api/photos';
    const isPhoto = pathname.startsWith('/photos/');
    if (!isApi && !isPhoto) return false;

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end();
      return true;
    }
    if (isApi) {
      sendJson(req, res);
      return true;
    }
    const rel = pathname.slice('/photos/'.length);
    const file = safeJoin(ROOT, rel);
    if (!file || !IMAGE_EXT.test(file)) {
      notFound(res, 403);
      return true;
    }
    // Excluded files are not part of the library: same answer as a missing one.
    if (exclude?.test(path.relative(ROOT, file).split(path.sep).join('/'))) {
      notFound(res);
      return true;
    }
    // Revalidated on every load (cheap 304): a photo turned on disk is never shown stale.
    if (!(await sendFile(req, res, file, 'no-cache'))) notFound(res);
    return true;
  }

  /** First scan, then rescans every `rescanMinutes` (0 disables). */
  async function start() {
    await loadToday();
    await scan();
    if (rescanMinutes > 0 && !timer) {
      timer = setInterval(() => void scan().catch((e) => warn(`[scan] ${e}`)), rescanMinutes * 60_000);
      timer.unref();
    }
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    if (heartbeat) clearInterval(heartbeat);
    heartbeat = null;
    for (const res of clients) res.end();
    clients.clear();
  }

  return { root: ROOT, scan, start, stop, handle };
}

/** Startup log line about the "Girar" feature. */
export function rotateStatus(jpegtran) {
  return jpegtran
    ? `girar fotos: ligado (${jpegtran})`
    : 'girar fotos: desligado — instale o jpegtran (sudo apt install libjpeg-turbo-progs)';
}

/* ---------------- vite plugin ---------------- */

/**
 * Mounts the photo API on the Vite dev/preview server when PHOTOS_DIR is set
 * (environment or .env.local). Without it, the app stays in browser mode.
 */
export function photoApi() {
  /** @type {Record<string, string>} */
  let env = {};

  async function mount(server, logger) {
    // Server clock (São Paulo) is always available, even in browser mode.
    server.middlewares.use((req, res, next) => {
      if (!handleTime(req, res)) next();
    });
    const dir = env.PHOTOS_DIR?.trim();
    if (!dir) {
      logger.info('[fotos] PHOTOS_DIR não definido: modo navegador (escolha a pasta pelo botão).');
      return;
    }
    const root = path.resolve(dir);
    const info = await stat(root).catch(() => null);
    if (!info?.isDirectory()) {
      logger.warn(`[fotos] Pasta não encontrada: ${root} — seguindo no modo navegador.`);
      return;
    }
    const exclude = parseExclude(env.PHOTOS_EXCLUDE, (m) => logger.warn(m));
    if (exclude) logger.info(`[fotos] excluindo: ${exclude}`);
    const jpegtran = await findJpegtran({ JPEGTRAN: env.JPEGTRAN });
    logger.info(`[fotos] ${rotateStatus(jpegtran)}`);
    const lib = createPhotoLibrary({
      root,
      rescanMinutes: Number(env.RESCAN_MINUTES ?? 30),
      exclude,
      stateFile: path.resolve(env.STATE_FILE?.trim() || path.join(process.cwd(), '.data', 'today.json')),
      jpegtran,
      log: (m) => logger.info(m, { timestamp: true }),
      warn: (m) => logger.warn(m, { timestamp: true }),
    });
    server.middlewares.use((req, res, next) => {
      lib.handle(req, res).then((done) => done || next(), next);
    });
    server.httpServer?.once('close', () => lib.stop());
    logger.info(`[fotos] modo servidor: ${root}`);
    void lib.start().catch((e) => logger.error(`[scan] ${e}`));
  }

  return {
    name: 'iphotoframe:photo-api',
    async config(_config, { mode }) {
      const { loadEnv } = await import('vite');
      // Prefix '' = every variable; the shell environment wins over .env files.
      env = loadEnv(mode, process.cwd(), '');
    },
    configureServer(server) {
      return mount(server, server.config.logger);
    },
    configurePreviewServer(server) {
      return mount(server, server.config.logger);
    },
  };
}
