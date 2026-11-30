/**
 * iPhotoFrame — biblioteca de fotos (varredura do disco + rotas /api/photos e /photos/*).
 *
 * Usada pelo servidor de produção (server/index.mjs) e, no desenvolvimento,
 * pelo plugin do Vite (photoApi), para que `npm run dev` também tenha o modo servidor.
 */
import { createReadStream } from 'node:fs';
import { opendir, stat } from 'node:fs/promises';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { handleTime } from './clock.mjs';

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
  const etag = `W/"${info.size.toString(16)}-${Math.floor(info.mtimeMs).toString(16)}"`;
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

/**
 * @param {{ root: string, rescanMinutes?: number, exclude?: RegExp, log?: (msg: string) => void, warn?: (msg: string) => void }} options
 *   `exclude` is tested against the path relative to `root`, with `/` separators (folders and files).
 */
export function createPhotoLibrary({ root, rescanMinutes = 30, exclude, log = console.log, warn = console.warn }) {
  const ROOT = path.resolve(root);
  let library = { name: path.basename(ROOT) || ROOT, count: 0, images: [] };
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
      libraryJson = Buffer.from(JSON.stringify(library));
      libraryGz = gzipSync(libraryJson);
      log(`[scan] ${images.length} fotos em ${ROOT} (${Date.now() - started} ms)`);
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

  /** Serves /api/photos and /photos/*. Returns false for any other route. */
  async function handle(req, res) {
    const pathname = requestPath(req);
    if (pathname === null) return false;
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
    if (!(await sendFile(req, res, file, 'public, max-age=86400'))) notFound(res);
    return true;
  }

  /** First scan, then rescans every `rescanMinutes` (0 disables). */
  async function start() {
    await scan();
    if (rescanMinutes > 0 && !timer) {
      timer = setInterval(() => void scan().catch((e) => warn(`[scan] ${e}`)), rescanMinutes * 60_000);
      timer.unref();
    }
  }

  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
  }

  return { root: ROOT, scan, start, stop, handle };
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
    const lib = createPhotoLibrary({
      root,
      rescanMinutes: Number(env.RESCAN_MINUTES ?? 30),
      exclude,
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
