import { uprightTurn, type Face, type Turn } from './faces/detect';
import { facesFor, rememberFaces } from './focus';

/** A photo ready to show: upright, plus a blurred copy for the letterbox background. */
export interface PreparedPhoto {
  /** the photo, turned upright if it was stored sideways */
  image: HTMLImageElement;
  /** tiny, pre-blurred copy (stretched behind a letterboxed photo) */
  blur: HTMLImageElement;
  /** rotation applied, in degrees clockwise */
  turn: Turn;
  /** frees the object URLs created here */
  dispose: () => void;
}

/** Longest side of a re-encoded (turned) photo. iPad 2's WebGL texture limit is 2048. */
const MAX_TURNED = 2048;
/** Longest side of the blurred copy; the browser's smooth upscaling does the rest of the blur. */
const BLUR_SIZE = 64;
/** Brightness of the blurred background (1 = unchanged). */
const BLUR_DIM = 0.72;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('falha ao carregar a imagem preparada'));
    img.src = src;
  });
}

/** Canvas → URL. `toBlob` is missing on Safari < 11 (iPad 2): fall back to a data URL. */
function canvasUrl(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<{ url: string; revoke: boolean }> {
  if (typeof canvas.toBlob === 'function' && typeof URL !== 'undefined' && URL.createObjectURL) {
    return new Promise((resolve) =>
      canvas.toBlob(
        (blob) => resolve(blob ? { url: URL.createObjectURL(blob), revoke: true } : { url: canvas.toDataURL(type, quality), revoke: false }),
        type,
        quality,
      ),
    );
  }
  return Promise.resolve({ url: canvas.toDataURL(type, quality), revoke: false });
}

/** Draws `img` turned by `turn` degrees clockwise. */
function turnedCanvas(img: HTMLImageElement, turn: Turn, maxSide: number): HTMLCanvasElement {
  const k = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * k);
  const h = Math.round(img.naturalHeight * k);
  const canvas = document.createElement('canvas');
  canvas.width = turn ? h : w;
  canvas.height = turn ? w : h;
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((turn * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  return canvas;
}

/** Faces of the original photo, expressed in the turned photo (no second detection pass). */
function turnFaces(faces: Face[], turn: Turn): Face[] {
  if (!turn) return faces;
  return faces
    .filter((f) => f.turn === turn)
    .map((f) =>
      turn === 90
        ? { x: 1 - f.y, y: f.x, w: f.h, h: f.w, q: f.q, turn: 0 as Turn } // clockwise
        : { x: f.y, y: 1 - f.x, w: f.h, h: f.w, q: f.q, turn: 0 as Turn }, // counter-clockwise
    );
}

/** Separable box blur on RGBA pixels, in place (a few passes ≈ gaussian). */
function boxBlur(data: Uint8ClampedArray, w: number, h: number, radius: number, passes: number): void {
  const tmp = new Uint8ClampedArray(data.length);
  const pass = (src: Uint8ClampedArray, dst: Uint8ClampedArray, horizontal: boolean) => {
    const [len, lines] = horizontal ? [w, h] : [h, w];
    for (let line = 0; line < lines; line++) {
      for (let i = 0; i < len; i++) {
        let r = 0;
        let g = 0;
        let b = 0;
        let n = 0;
        for (let k = -radius; k <= radius; k++) {
          const j = Math.min(len - 1, Math.max(0, i + k));
          const p = 4 * (horizontal ? line * w + j : j * w + line);
          r += src[p];
          g += src[p + 1];
          b += src[p + 2];
          n++;
        }
        const o = 4 * (horizontal ? line * w + i : i * w + line);
        dst[o] = r / n;
        dst[o + 1] = g / n;
        dst[o + 2] = b / n;
        dst[o + 3] = 255;
      }
    }
  };
  for (let p = 0; p < passes; p++) {
    pass(data, tmp, true);
    pass(tmp, data, false);
  }
}

async function blurredCopy(img: HTMLImageElement): Promise<{ image: HTMLImageElement; url: string; revoke: boolean }> {
  const k = BLUR_SIZE / Math.max(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * k));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
  boxBlur(pixels.data, canvas.width, canvas.height, 2, 3);
  // Slightly darker, so the sharp photo in front stands out (baked in: the glass samples this too).
  for (let i = 0; i < pixels.data.length; i += 4) {
    pixels.data[i] *= BLUR_DIM;
    pixels.data[i + 1] *= BLUR_DIM;
    pixels.data[i + 2] *= BLUR_DIM;
  }
  ctx.putImageData(pixels, 0, 0);
  const out = await canvasUrl(canvas, 'image/png');
  return { image: await loadImage(out.url), ...out };
}

/**
 * Turns a sideways photo upright (decided by where faces were found) and builds its blurred
 * background copy. Never throws: on any failure the original photo is used as-is.
 */
export async function preparePhoto(img: HTMLImageElement): Promise<PreparedPhoto> {
  const urls: string[] = [];
  const dispose = () => urls.forEach((u) => URL.revokeObjectURL(u));

  let image = img;
  let turn: Turn = 0;
  try {
    const faces = await facesFor(img);
    turn = uprightTurn(faces);
    if (turn) {
      const out = await canvasUrl(turnedCanvas(img, turn, MAX_TURNED), 'image/jpeg', 0.92);
      if (out.revoke) urls.push(out.url);
      image = await loadImage(out.url);
      rememberFaces(image, turnFaces(faces, turn));
    }
  } catch {
    image = img;
    turn = 0;
  }

  let blur = image;
  try {
    const b = await blurredCopy(image);
    if (b.revoke) urls.push(b.url);
    blur = b.image;
  } catch {
    /* no canvas: the letterbox background simply uses the photo itself */
  }

  return { image, blur, turn, dispose };
}
