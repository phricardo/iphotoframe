/**
 * iPhotoFrame — girar fotos JPEG no disco, sem perda (jpegtran, pacote libjpeg-turbo-progs).
 *
 * A rotação vai para os pixels (não só para a tag EXIF Orientation): navegadores antigos
 * (Safari 9 / iPad 2) não aplicam a tag em todos os caminhos de desenho. Depois de girar,
 * a tag fica em 1, então todo navegador e todo visualizador de fotos mostra igual.
 */
import { spawn } from 'node:child_process';
import { constants } from 'node:fs';
import { access, chmod, readFile, rename, rm, stat, utimes, writeFile } from 'node:fs/promises';
import path from 'node:path';

export const JPEG_EXT = /\.jpe?g$/i;

/* ---------------- EXIF Orientation ---------------- */

/**
 * Finds the EXIF Orientation tag (0x0112) in IFD0.
 * @returns {{ value: number, offset: number, littleEndian: boolean } | null}
 */
export function readOrientation(buf) {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let pos = 2;
  while (pos + 4 <= buf.length) {
    if (buf[pos] !== 0xff) return null;
    const marker = buf[pos + 1];
    if (marker === 0xff) {
      pos++; // fill byte
      continue;
    }
    if (marker === 0xda || marker === 0xd9) return null; // image data: no more headers
    const len = buf.readUInt16BE(pos + 2);
    const start = pos + 4;
    if (marker === 0xe1 && start + 14 <= buf.length && buf.toString('latin1', start, start + 6) === 'Exif\0\0') {
      const tiff = start + 6;
      const end = Math.min(buf.length, pos + 2 + len);
      const le = buf.toString('latin1', tiff, tiff + 2) === 'II';
      const u16 = (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o));
      const u32 = (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o));
      const ifd = tiff + u32(tiff + 4);
      if (ifd + 2 > end) return null;
      const count = u16(ifd);
      for (let i = 0; i < count; i++) {
        const entry = ifd + 2 + i * 12;
        if (entry + 12 > end) return null;
        if (u16(entry) === 0x0112) {
          const value = u16(entry + 8);
          return value >= 1 && value <= 8 ? { value, offset: entry + 8, littleEndian: le } : null;
        }
      }
      return null;
    }
    pos += 2 + len;
  }
  return null;
}

/** Sets the Orientation tag found by readOrientation to `value`, in place. */
export function writeOrientation(buf, info, value) {
  if (info.littleEndian) buf.writeUInt16LE(value, info.offset);
  else buf.writeUInt16BE(value, info.offset);
}

/* ---------------- orientation algebra ---------------- */

// 2×2 matrices on (x, y), y pointing down, mapping the stored image to the displayed one.
const M = {
  none: [1, 0, 0, 1],
  flipH: [-1, 0, 0, 1],
  rot180: [-1, 0, 0, -1],
  flipV: [1, 0, 0, -1],
  transpose: [0, 1, 1, 0],
  rot90: [0, -1, 1, 0],
  transverse: [0, -1, -1, 0],
  rot270: [0, 1, -1, 0],
};

/** EXIF Orientation value → transform that shows the image upright. */
const EXIF = [null, M.none, M.flipH, M.rot180, M.flipV, M.transpose, M.rot90, M.transverse, M.rot270];
const ROTATE = { 90: M.rot90, 180: M.rot180, 270: M.rot270 };

const JPEGTRAN_ARGS = [
  [M.none, []],
  [M.flipH, ['-flip', 'horizontal']],
  [M.rot180, ['-rotate', '180']],
  [M.flipV, ['-flip', 'vertical']],
  [M.transpose, ['-transpose']],
  [M.rot90, ['-rotate', '90']],
  [M.transverse, ['-transverse']],
  [M.rot270, ['-rotate', '270']],
];

/** a·b: apply b, then a. */
const mul = (a, b) => [
  a[0] * b[0] + a[1] * b[2],
  a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2],
  a[2] * b[1] + a[3] * b[3],
];

/**
 * jpegtran arguments that turn the stored pixels into "what is shown now (EXIF applied),
 * turned `degrees` clockwise". The result is stored with Orientation = 1.
 */
export function jpegtranArgs(orientation, degrees) {
  const total = mul(ROTATE[degrees], EXIF[orientation] ?? M.none);
  const found = JPEGTRAN_ARGS.find(([m]) => m.every((v, i) => v === total[i]));
  return found[1];
}

/* ---------------- jpegtran ---------------- */

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    let stderr = '';
    const child = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(stderr.trim() || `${cmd} saiu com ${code}`))));
  });
}

/** Path of a working jpegtran (JPEGTRAN env or PATH), or null. */
export async function findJpegtran(env = process.env) {
  const cmd = env.JPEGTRAN?.trim() || 'jpegtran';
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      resolve(ok ? cmd : null);
    };
    try {
      const child = spawn(cmd, ['-version'], { stdio: 'ignore' });
      child.on('error', () => finish(false));
      child.on('exit', () => finish(true));
      setTimeout(() => {
        child.kill();
        finish(false);
      }, 5000).unref();
    } catch {
      finish(false);
    }
  });
}

/**
 * Turns a JPEG `degrees` (90/180/270) clockwise on disk, losslessly, keeping EXIF and the file dates.
 * Throws with `code` 'EACCES' / 'EROFS' / 'EPERM' when the folder or the file is not writable.
 */
export async function rotateJpeg(file, degrees, jpegtran) {
  const dir = path.dirname(file);
  await access(dir, constants.W_OK);
  await access(file, constants.W_OK);

  const info = await stat(file);
  const original = await readFile(file);
  const orientation = readOrientation(original);
  const args = jpegtranArgs(orientation?.value ?? 1, degrees);
  // Hidden temp file next to the photo (same disk, so rename is atomic; the scan skips dotfiles).
  const tmp = path.join(dir, `.${path.basename(file)}.iphotoframe-tmp`);

  try {
    let out;
    if (args.length) {
      // -trim: drops the few edge pixels (< 16) that cannot be turned losslessly.
      await run(jpegtran, ['-copy', 'all', '-trim', ...args, '-outfile', tmp, file]);
      out = await readFile(tmp);
    } else {
      out = Buffer.from(original); // only the tag changes
    }
    const tag = readOrientation(out);
    if (tag && tag.value !== 1) {
      writeOrientation(out, tag, 1);
      await writeFile(tmp, out);
    } else if (!args.length) {
      await writeFile(tmp, out);
    }
    await chmod(tmp, info.mode & 0o7777).catch(() => undefined);
    await rename(tmp, file);
    await utimes(file, info.atime, info.mtime).catch(() => undefined);
  } catch (e) {
    await rm(tmp, { force: true }).catch(() => undefined);
    throw e;
  }
}
