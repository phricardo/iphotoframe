
/** A photo ready to show, plus a blurred copy for the letterbox background. */
export interface PreparedPhoto {
  /** the photo, exactly as stored (never cropped or turned) */
  image: HTMLImageElement;
  /** tiny, pre-blurred copy (stretched behind a letterboxed photo) */
  blur: HTMLImageElement;
  /** frees the object URLs created here */
  dispose: () => void;
}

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

/** Builds the blurred background copy. Never throws: on failure the photo itself is the background. */
export async function preparePhoto(image: HTMLImageElement): Promise<PreparedPhoto> {
  const urls: string[] = [];
  const dispose = () => urls.forEach((u) => URL.revokeObjectURL(u));

  let blur = image;
  try {
    const b = await blurredCopy(image);
    if (b.revoke) urls.push(b.url);
    blur = b.image;
  } catch {
    /* no canvas: the letterbox background simply uses the photo itself */
  }

  return { image, blur, dispose };
}
