#!/usr/bin/env node
/**
 * iPhotoFrame — servidor (Node >= 18, sem dependências).
 *
 *   node server/index.mjs --dir /media/hd/fotos [--port 8080] [--host 0.0.0.0] [--rescan 30] [--exclude <regex>] [--state <arquivo>]
 *
 * Também aceita as variáveis PHOTOS_DIR, PORT, HOST, RESCAN_MINUTES, PHOTOS_EXCLUDE, STATE_FILE, JPEGTRAN.
 * --state: onde guardar a foto sorteada de novo para o dia (padrão: .data/today.json no app).
 * --exclude: regex (sem diferenciar maiúsculas) testada contra o caminho relativo das
 * pastas e fotos, com "/" — ex.: '(^|/)_catalogo(/|$)|_\d{3}\.[a-z0-9]+$' ignora cópias _001.
 */
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleTime } from './clock.mjs';
import { findJpegtran } from './jpegRotate.mjs';
import { createPhotoLibrary, notFound, parseExclude, requestPath, rotateStatus, safeJoin, sendFile } from './photoLibrary.mjs';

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
const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(APP_DIR, 'dist');
const STATE_FILE = path.resolve(arg('state') ?? process.env.STATE_FILE ?? path.join(APP_DIR, '.data', 'today.json'));

const EXCLUDE = parseExclude(arg('exclude') ?? process.env.PHOTOS_EXCLUDE);
if (EXCLUDE) console.log(`Excluindo: ${EXCLUDE}`);

// "Girar": turns JPEGs on disk losslessly with jpegtran (package libjpeg-turbo-progs).
const JPEGTRAN = await findJpegtran();
console.log(rotateStatus(JPEGTRAN));

const library = createPhotoLibrary({
  root: ROOT,
  rescanMinutes: RESCAN_MIN,
  exclude: EXCLUDE,
  stateFile: STATE_FILE,
  jpegtran: JPEGTRAN,
});

/* ---------------- http ---------------- */

const server = createServer(async (req, res) => {
  const pathname = requestPath(req);
  if (pathname === null) return notFound(res, 400);

  // API routes check their own methods (POST /api/today).
  if (handleTime(req, res)) return;
  if (await library.handle(req, res)) return;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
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
  console.log(`iPhotoFrame em http://${shown}:${PORT}  (fotos: ${ROOT})`);
});

await library.start();

// Open event streams (/api/events) never end on their own: close them, or shutdown would hang.
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    library.stop();
    server.close(() => process.exit(0));
    server.closeAllConnections?.();
  });
}
