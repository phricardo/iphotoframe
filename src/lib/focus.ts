import smartcrop from 'smartcrop';
import { detectFaces, type Face } from './faces/detect';

/** Where the cover-crop sits, as CSS `object-position` fractions (0 = left/top, 1 = right/bottom). */
export interface Focus {
  x: number;
  y: number;
}

/** Fallback when analysis is unavailable: centred horizontally, nudged up (heads live in the top third). */
export const DEFAULT_FOCUS: Focus = { x: 0.5, y: 0.33 };

/** Longest side of the copy that is analysed; smartcrop works at ~256 px anyway. */
const ANALYSIS_SIZE = 384;

const cache = new Map<string, Focus>();
const CACHE_MAX = 24;

const clamp01 = (v: number) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0.5);

/**
 * Same math as CSS `object-fit: cover; object-position: <x*100>% <y*100>%`:
 * where an iw×ih image is drawn inside a vw×vh box.
 */
export function coverRect(iw: number, ih: number, vw: number, vh: number, focus: Focus) {
  const s = Math.max(vw / iw, vh / ih);
  const w = iw * s;
  const h = ih * s;
  return { x: (vw - w) * focus.x, y: (vh - h) * focus.y, w, h };
}

/** Same math as CSS `background-size: contain; background-position: center`. */
export function containRect(iw: number, ih: number, vw: number, vh: number) {
  const s = Math.min(vw / iw, vh / ih);
  const w = iw * s;
  const h = ih * s;
  return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
}

/** How the photo fills the screen: whole screen, or whole photo over a blurred copy. */
export type FitMode = 'cover' | 'contain';

/**
 * Same orientation as the screen (landscape on a TV, portrait on a phone held upright) → fill it.
 * Different orientation → show the whole photo (letterboxed), so nothing important is cut.
 * Near-square photos count as either.
 */
export function fitMode(iw: number, ih: number, vw: number, vh: number): FitMode {
  const photo = iw / ih;
  const screen = vw / vh;
  const portrait = (a: number) => a < 0.95;
  const landscape = (a: number) => a > 1.05;
  return (portrait(photo) && landscape(screen)) || (landscape(photo) && portrait(screen)) ? 'contain' : 'cover';
}

/** Converts a crop of an image (same aspect as the viewport) into object-position fractions. */
export function cropToFocus(iw: number, ih: number, crop: { x: number; y: number; width: number; height: number }): Focus {
  const freeX = iw - crop.width;
  const freeY = ih - crop.height;
  return {
    x: freeX > 1 ? clamp01(crop.x / freeX) : 0.5,
    y: freeY > 1 ? clamp01(crop.y / freeY) : 0.5,
  };
}

/* ---------------- faces → framing ---------------- */

interface Span {
  lo: number;
  hi: number;
  weight: number;
}

/** Share of the free space left above heads on a vertical crop (heads in the upper part, not dead centre). */
const HEADROOM = 0.35;

/**
 * Where the heads are along one axis, in image fractions. A face box covers roughly brows to mouth;
 * a head adds hair above and chin below (sideways faces: same margin on both sides).
 */
function headSpans(faces: Face[], axis: 'x' | 'y'): Span[] {
  return faces.map((f) => {
    const c = axis === 'x' ? f.x : f.y;
    const s = axis === 'x' ? f.w : f.h;
    const [up, down] = axis === 'y' && !f.turn ? [1.0, 0.8] : [0.8, 0.8];
    return {
      lo: Math.max(0, c - up * s),
      hi: Math.min(1, c + down * s),
      // confident detections count fully; weak ones (possible false positives) count less
      weight: Math.min(1, f.q / 40),
    };
  });
}

/**
 * Start of a window of length `len` (0..1 of the image) along one axis that keeps the most heads whole.
 * All heads fit → frame them all; otherwise → the window holding the most (weighted) heads.
 */
function placeWindow(spans: Span[], len: number, headroom: number): number {
  const clamp = (v: number) => Math.min(1 - len, Math.max(0, v));
  const frame = (inside: Span[]) => {
    const lo = Math.min(...inside.map((s) => s.lo));
    const hi = Math.max(...inside.map((s) => s.hi));
    return clamp(lo - (len - (hi - lo)) * headroom);
  };

  const all = Math.max(...spans.map((s) => s.hi)) - Math.min(...spans.map((s) => s.lo));
  if (all <= len) return frame(spans);

  // Candidate windows start at a head's top or end at a head's bottom.
  let best: { start: number; score: number; inside: Span[] } | null = null;
  for (const start of spans.flatMap((s) => [clamp(s.lo), clamp(s.hi - len)])) {
    const inside = spans.filter((s) => s.lo >= start - 1e-6 && s.hi <= start + len + 1e-6);
    const score = inside.reduce((t, s) => t + s.weight + (s.hi - s.lo) * 0.01, 0);
    if (!best || score > best.score + 1e-9) best = { start, score, inside };
  }
  if (!best || !best.inside.length) {
    // Every head is larger than the window (close-up): centre on the most confident one.
    const main = spans.reduce((a, b) => (b.weight > a.weight ? b : a));
    return clamp((main.lo + main.hi) / 2 - len / 2);
  }
  return frame(best.inside);
}

/**
 * Framing that keeps detected heads whole when an iw×ih photo is cover-cropped to vw×vh.
 * Returns null when there are no faces (the caller falls back to content-aware cropping).
 */
export function headsToFocus(faces: Face[], iw: number, ih: number, vw: number, vh: number): Focus | null {
  if (!faces.length) return null;
  const s = Math.max(vw / iw, vh / ih);
  const visW = vw / s / iw; // visible share of the image width
  const visH = vh / s / ih;
  const focus: Focus = { x: 0.5, y: 0.5 };
  if (visW < 0.999) {
    const start = placeWindow(headSpans(faces, 'x'), visW, 0.5);
    focus.x = clamp01(start / (1 - visW));
  }
  if (visH < 0.999) {
    const start = placeWindow(headSpans(faces, 'y'), visH, HEADROOM);
    focus.y = clamp01(start / (1 - visH));
  }
  return focus;
}

/** No faces: content-aware crop (skin, detail, saturation, rule of thirds). */
async function contentFocus(img: HTMLImageElement, vw: number, vh: number): Promise<Focus> {
  try {
    const k = Math.min(1, ANALYSIS_SIZE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const { topCrop } = await smartcrop.crop(canvas, { width: vw, height: vh, minScale: 1 });
    return cropToFocus(canvas.width, canvas.height, topCrop);
  } catch {
    return DEFAULT_FOCUS; // tainted canvas, no 2D context…
  }
}

/* ---------------- entry point ---------------- */

/** Faces per photo (independent of the screen shape, so a rotation only re-runs the cheap part). */
const faceCache = new Map<string, Promise<Face[]>>();

/** Faces found in a photo already analysed (for the `?debug=focus` overlay). */
export function facesFor(img: HTMLImageElement): Promise<Face[]> {
  const key = img.currentSrc || img.src;
  let hit = faceCache.get(key);
  if (!hit) {
    hit = detectFaces(img).catch(() => [] as Face[]);
    if (faceCache.size >= CACHE_MAX) faceCache.delete(faceCache.keys().next().value!);
    faceCache.set(key, hit);
  }
  return hit;
}

/** Stores faces already known for an image (e.g. a photo we turned upright ourselves). */
export function rememberFaces(img: HTMLImageElement, faces: Face[]): void {
  if (faceCache.size >= CACHE_MAX) faceCache.delete(faceCache.keys().next().value!);
  faceCache.set(img.currentSrc || img.src, Promise.resolve(faces));
}
/**
 * Picks the part of the photo worth keeping when it is cover-cropped to a vw×vh screen:
 * keeps every detected head whole (or as many as fit); with no faces, content-aware crop
 * (skin, detail, saturation, rule of thirds).
 */
export async function computeFocus(img: HTMLImageElement, vw: number, vh: number): Promise<Focus> {
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (!iw || !ih || !vw || !vh) return DEFAULT_FOCUS;

  // Same aspect → nothing is cropped, nothing to decide.
  if (Math.abs(iw / ih - vw / vh) < 0.01) return { x: 0.5, y: 0.5 };

  const key = `${img.currentSrc || img.src}|${(vw / vh).toFixed(2)}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const focus = headsToFocus(await facesFor(img), iw, ih, vw, vh) ?? (await contentFocus(img, vw, vh));

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, focus);
  return focus;
}

export const objectPosition = (f: Focus) => `${(f.x * 100).toFixed(1)}% ${(f.y * 100).toFixed(1)}%`;
