import { coverRect, DEFAULT_FOCUS, type Focus } from './focus';

const SAMPLE_WIDTH = 160;

interface Cached {
  key: string;
  data: ImageData;
  scale: number; // sample px per css px
}

const cache = new WeakMap<HTMLImageElement, Cached>();

/** sRGB 0..255 → linear 0..1 lookup table. */
const LINEAR = Array.from({ length: 256 }, (_, i) => {
  const c = i / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});

/** Draws the image cover-fitted to the viewport (same math as the Backdrop) into a tiny canvas. */
function viewportSample(img: HTMLImageElement, focus: Focus): Cached | null {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const key = `${vw}x${vh}@${focus.x},${focus.y}`;
  const hit = cache.get(img);
  if (hit && hit.key === key) return hit;

  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  if (!iw || !ih || !vw || !vh) return null;

  const scale = SAMPLE_WIDTH / vw;
  const cw = SAMPLE_WIDTH;
  const ch = Math.max(1, Math.round(vh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  const r = coverRect(iw, ih, vw, vh, focus);
  ctx.drawImage(img, r.x * scale, r.y * scale, r.w * scale, r.h * scale);

  const entry = { key, data: ctx.getImageData(0, 0, cw, ch), scale };
  cache.set(img, entry);
  return entry;
}

/** Average relative luminance (0..1) of the backdrop behind a viewport rect, or null if unavailable. */
export function regionLuminance(img: HTMLImageElement, rect: DOMRect, focus: Focus = DEFAULT_FOCUS): number | null {
  try {
    const sample = viewportSample(img, focus);
    if (!sample) return null;
    const { data, scale } = sample;
    const x0 = Math.max(0, Math.floor(rect.left * scale));
    const y0 = Math.max(0, Math.floor(rect.top * scale));
    const x1 = Math.min(data.width, Math.ceil(rect.right * scale));
    const y1 = Math.min(data.height, Math.ceil(rect.bottom * scale));
    if (x1 <= x0 || y1 <= y0) return null;

    let sum = 0;
    let n = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = (y * data.width + x) * 4;
        sum += 0.2126 * LINEAR[data.data[i]] + 0.7152 * LINEAR[data.data[i + 1]] + 0.0722 * LINEAR[data.data[i + 2]];
        n++;
      }
    }
    return n ? sum / n : null;
  } catch {
    return null;
  }
}
