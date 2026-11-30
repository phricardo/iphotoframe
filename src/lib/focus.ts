/** Where a cover-filled photo sits, as CSS `background-position` fractions (0 = left/top, 1 = right/bottom). */
export interface Focus {
  x: number;
  y: number;
}

/** Photos are always centred: nothing is guessed or cropped on purpose. */
export const DEFAULT_FOCUS: Focus = { x: 0.5, y: 0.5 };

/**
 * Same math as CSS `background-size: cover; background-position: <x*100>% <y*100>%`:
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

/** How the photo is shown: filling the screen, or whole and centred over a blurred copy of itself. */
export type FitMode = 'cover' | 'contain';

/** Fill the screen only when at most this share of the photo would be hidden (shapes practically equal). */
const COVER_TOLERANCE = 0.05;
/** Screens narrower than this (width/height) are phones held upright; an upright iPad is 0.75. */
const PHONE_PORTRAIT = 0.62;

/**
 * Every photo is shown whole, scaled down to fit and centred over its blurred copy, except:
 * - the photo has (almost) the screen's shape, e.g. a 4:3 photo on an iPad 2 (1024×768 / 768×1024);
 * - a vertical photo on a phone held upright, which fills the whole screen.
 */
export function fitMode(iw: number, ih: number, vw: number, vh: number): FitMode {
  if (!iw || !ih || !vw || !vh) return 'contain';
  const photo = iw / ih;
  const screen = vw / vh;
  const hidden = 1 - Math.min(photo, screen) / Math.max(photo, screen);
  if (hidden <= COVER_TOLERANCE) return 'cover';
  if (screen < PHONE_PORTRAIT && photo < 1) return 'cover';
  return 'contain';
}
