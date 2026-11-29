import smartcrop from 'smartcrop';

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

/** Converts a crop of an image (same aspect as the viewport) into object-position fractions. */
export function cropToFocus(iw: number, ih: number, crop: { x: number; y: number; width: number; height: number }): Focus {
  const freeX = iw - crop.width;
  const freeY = ih - crop.height;
  return {
    x: freeX > 1 ? clamp01(crop.x / freeX) : 0.5,
    y: freeY > 1 ? clamp01(crop.y / freeY) : 0.5,
  };
}

/**
 * Picks the part of the photo worth keeping when it is cover-cropped to a vw×vh screen
 * (skin, detail, saturation and rule of thirds — so heads are not cut off).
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

  let focus = DEFAULT_FOCUS;
  try {
    const k = Math.min(1, ANALYSIS_SIZE / Math.max(iw, ih));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(iw * k));
    canvas.height = Math.max(1, Math.round(ih * k));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const { topCrop } = await smartcrop.crop(canvas, { width: vw, height: vh, minScale: 1 });
    focus = cropToFocus(canvas.width, canvas.height, topCrop);
  } catch {
    /* tainted canvas, no 2D context…: keep the default */
  }

  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, focus);
  return focus;
}

export const objectPosition = (f: Focus) => `${(f.x * 100).toFixed(1)}% ${(f.y * 100).toFixed(1)}%`;
