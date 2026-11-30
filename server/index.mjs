#!/usr/bin/env node
/**
 * iPhotoFrame — servidor (Node >= 18, sem dependências).
 *
 *   node server/index.mjs --dir /media/hd/fotos [--port 8080] [--host 0.0.0.0] [--rescan 30] [--exclude <regex>]
 *
 * Também aceita as variáveis PHOTOS_DIR, PORT, HOST, RESCAN_MINUTES, PHOTOS_EXCLUDE.
 * --exclude: regex (sem diferenciar maiúsculas) testada contra o caminho relativo das
 * pastas e fotos, com "/" — ex.: '(^|/)_catalogo(/|$)|_\d{3}\.[a-z0-9]+$' ignora cópias _001.
 */
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleTime } from './clock.mjs';
import { createPhotoLibrary, notFound, parseExclude, requestPath, safeJoin, sendFile } from './photoLibrary.mjs';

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

const EXCLUDE = parseExclude(arg('exclude') ?? process.env.PHOTOS_EXCLUDE);
if (EXCLUDE) console.log(`Excluindo: ${EXCLUDE}`);

const library = createPhotoLibrary({ root: ROOT, rescanMinutes: RESCAN_MIN, exclude: EXCLUDE });

/* ---------------- http ---------------- */

const server = createServer(async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end();
  }

  const pathname = requestPath(req);
  if (pathname === null) return notFound(res, 400);

  if (handleTime(req, res)) return;
  if (await library.handle(req, res)) return;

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

for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
