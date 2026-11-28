#!/usr/bin/env node
/**
 * Foto do Dia — servidor (Node >= 18, sem dependências).
 *
 *   node server/index.mjs --dir /media/hd/fotos [--port 8080] [--host 0.0.0.0] [--rescan 30]
 *
 * Também aceita as variáveis PHOTOS_DIR, PORT, HOST, RESCAN_MINUTES.
 */
import { createReadStream } from 'node:fs';
import { opendir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

/* ---------------- config ---------------- */

function arg(name) {
  const i = process.argv.indexOf(`--${name}`);
  if (i !== -1 && process.argv[i + 1]) return process.argv[i + 1];
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq ? eq.slice(name.length + 3) : undefined;
}

const PHOTOS_DIR = arg('dir') ?? process.env.PHOTOS_DIR;
const PORT = Number(arg('port') ?? process.env.PORT ?? 8080);
const HOST = arg('host') ?? process.env.HOST ?? '0.0.0.0';
const RESCAN_MIN = Number(arg('rescan') ?? process.env.RESCAN_MINUTES ?? 30);

if (!PHOTOS_DIR) {
  console.error('Uso: node server/index.mjs --dir /caminho/das/fotos [--port 8080]');
  process.exit(1);
}

const ROOT = path.resolve(PHOTOS_DIR);
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const IMAGE_EXT = /\.(jpe?g|png|webp|gif|avif|bmp)$/i;
const IGNORED_DIRS = new Set(['lost+found', '$RECYCLE.BIN', 'System Volume Information', 'node_modules']);

const MIME = {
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

/* ---------------- scanning ---------------- */

const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

let library = { name: path.basename(ROOT) || ROOT, count: 0, images: [] };
let libraryGz = null;
let libraryJson = null;
let scanning = false;

async function walk(dir, rel, out) {
  let handle;
  try {
    handle = await opendir(dir);
  } catch (err) {
    console.warn(`[scan] não consegui ler ${dir}: ${err.code ?? err.message}`);
    return;
  }
  for await (const entry of handle) {
    const name = entry.name;
    if (name.startsWith('.') || IGNORED_DIRS.has(name)) continue;
    const relPath = rel ? `${rel}/${name}` : name;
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
    console.log(`[scan] ${images.length} fotos em ${ROOT} (${Date.now() - started} ms)`);
  } finally {
    scanning = false;
  }
}

/* ---------------- http ---------------- */

/** Resolves `rel` inside `base`, or null if it escapes it. */
function safeJoin(base, rel) {
  const full = path.resolve(base, '.' + path.sep + rel);
  return full === base || full.startsWith(base + path.sep) ? full : null;
}

async function sendFile(req, res, file, cacheControl) {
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

function notFound(res, code = 404) {
  res.writeHead(code, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(code === 403 ? 'Proibido' : 'Não encontrado');
}

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }

  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  } catch {
    return notFound(res, 400);
  }

  if (pathname === '/api/photos') return sendJson(req, res);

  if (pathname.startsWith('/photos/')) {
    const rel = pathname.slice('/photos/'.length);
    const file = safeJoin(ROOT, rel);
    if (!file || !IMAGE_EXT.test(file)) return notFound(res, 403);
    if (!(await sendFile(req, res, file, 'public, max-age=86400'))) notFound(res);
    return;
  }

  // Static app (Vite build) with SPA fallback.
  const rel = pathname === '/' ? 'index.html' : pathname.slice(1);
  const file = safeJoin(DIST, rel);
  const immutable = rel.startsWith('assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
  if (file && (await sendFile(req, res, file, immutable))) return;
  if (await sendFile(req, res, path.join(DIST, 'index.html'), 'no-cache')) return;
  res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('App não compilado. Rode "npm run build" antes de "npm start".');
});

await stat(ROOT).catch(() => {
  console.error(`Pasta não encontrada: ${ROOT}`);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const shown = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`Foto do Dia em http://${shown}:${PORT}  (fotos: ${ROOT})`);
});

await scan();
if (RESCAN_MIN > 0) setInterval(() => void scan().catch((e) => console.error('[scan]', e)), RESCAN_MIN * 60_000).unref();

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
