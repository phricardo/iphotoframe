import { clusterDetections, runCascade, unpackCascade, type Classifier, type Detection } from './pico';

/** A detected face, as fractions (0..1) of the image: centre and side of the square box. */
export interface Face {
  x: number;
  y: number;
  /** box side relative to the image width / height */
  w: number;
  h: number;
  /** detector confidence (summed cluster score) */
  q: number;
  /**
   * 0 = upright. 90 / -90 = found only in a rotated copy: the photo is stored sideways and must be
   * turned 90° clockwise / counter-clockwise to stand upright.
   */
  turn: Turn;
}

export type Turn = 0 | 90 | -90;

/** Longest side analysed. Tuned on real photos: same faces as 400 px, ~35% faster. */
const SIZE = 320;
/** Minimum cluster quality; below this, ornaments and windows start passing as faces. */
const MIN_QUALITY = 10;

let cascade: Promise<Classifier> | null = null;

function loadCascade(): Promise<Classifier> {
  if (!cascade) {
    cascade = fetch(`${import.meta.env.BASE_URL}models/facefinder`)
      .then((res) => {
        if (!res.ok) throw new Error(`facefinder: HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((buf) => unpackCascade(new Uint8Array(buf)))
      .catch((e) => {
        cascade = null; // allow a retry with the next photo
        throw e;
      });
  }
  return cascade;
}

/** Grayscale copy of the image, longest side ≤ SIZE. */
function grayscale(img: HTMLImageElement): { pixels: Uint8Array; w: number; h: number } {
  const k = Math.min(1, SIZE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const pixels = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < pixels.length; i++, p += 4) {
    pixels[i] = (2 * rgba[p] + 7 * rgba[p + 1] + rgba[p + 2]) / 10;
  }
  return { pixels, w, h };
}

/** Rotates a grayscale image 90° clockwise. */
function rotateCW(px: Uint8Array, w: number, h: number): Uint8Array {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[x * h + (h - 1 - y)] = px[y * w + x];
  return out;
}

function find(classify: Classifier, pixels: Uint8Array, w: number, h: number): Detection[] {
  const min = Math.min(w, h);
  const dets = runCascade({ pixels, nrows: h, ncols: w, ldim: w }, classify, {
    shiftfactor: 0.1,
    scalefactor: 1.1,
    minsize: Math.max(14, Math.round(min * 0.05)),
    maxsize: min,
  });
  return clusterDetections(dets, 0.2).filter((d) => d[3] >= MIN_QUALITY);
}

/** Finds faces in a loaded image: upright first; if none, in 90° rotated copies (photo stored sideways). */
export async function detectFaces(img: HTMLImageElement): Promise<Face[]> {
  const classify = await loadCascade();
  const { pixels, w, h } = grayscale(img);

  const faces: Face[] = find(classify, pixels, w, h).map(([r, c, s, q]) => ({
    x: c / w,
    y: r / h,
    w: s / w,
    h: s / h,
    q,
    turn: 0 as Turn,
  }));
  if (faces.length) return faces;

  // Photo stored sideways (no EXIF orientation): faces lie at 90° — look in rotated copies.
  // Clockwise copy is h×w; its (row, col) maps back to x = row, y = h - 1 - col.
  const cw = rotateCW(pixels, w, h);
  for (const [r, c, s, q] of find(classify, cw, h, w)) {
    faces.push({ x: r / w, y: 1 - c / h, w: s / w, h: s / h, q, turn: 90 });
  }
  // Counter-clockwise copy (= 3 × clockwise) is h×w; maps back to x = w - 1 - row, y = col.
  const ccw = rotateCW(rotateCW(cw, h, w), w, h);
  for (const [r, c, s, q] of find(classify, ccw, h, w)) {
    faces.push({ x: 1 - r / w, y: c / h, w: s / w, h: s / h, q, turn: -90 });
  }
  return faces;
}

/**
 * Minimum summed confidence before a photo is turned. Measured on 121 real photos: sideways faces scored
 * 13–270, and no photo without sideways people produced a sideways detection (the one stray, q14, lost
 * to the real face in the other direction — hence the "twice the other direction" rule below).
 */
const TURN_MIN_QUALITY = 12;

/**
 * How to turn the photo so people stand upright, from where faces were found.
 * Only when no face is upright and one direction clearly wins — a stray false positive never turns a photo.
 */
export function uprightTurn(faces: Face[]): Turn {
  if (!faces.length || faces.some((f) => f.turn === 0)) return 0;
  const sum = (t: Turn) => faces.filter((f) => f.turn === t).reduce((a, f) => a + f.q, 0);
  const cw = sum(90);
  const ccw = sum(-90);
  if (cw >= TURN_MIN_QUALITY && cw >= 2 * ccw) return 90;
  if (ccw >= TURN_MIN_QUALITY && ccw >= 2 * cw) return -90;
  return 0;
}
