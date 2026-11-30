import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_FOCUS, fitMode, type FitMode } from '../../lib/focus';
import { preparePhoto, type PreparedPhoto } from '../../lib/prepare';
import { BackdropContext } from './BackdropContext';
import styles from './Backdrop.module.css';

interface Layer {
  id: number;
  photo: PreparedPhoto;
  mode: FitMode;
}

interface BackdropProps {
  src: string;
  alt?: string;
  children?: ReactNode;
}

let nextId = 0;

/** Resolves once the image is ready to paint. `decode()` is missing on Safari < 11.1 (iPad 2). */
function loadImage(img: HTMLImageElement, src: string): Promise<void> {
  if (typeof img.decode === 'function') {
    img.src = src;
    return img.decode();
  }
  return new Promise((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error(`não foi possível carregar ${src}`));
    img.src = src;
  });
}

/** CSS `url()` value; JSON string quoting is valid CSS string quoting for these URLs. */
const cssUrl = (src: string) => `url(${JSON.stringify(src)})`;

/** Re-frame only when the screen shape changes, not on every pixel of a resize. */
const RESIZE_DEBOUNCE_MS = 200;

/** Fill the screen or show the whole photo over its blur, for the current window size (see fitMode). */
const modeFor = (photo: PreparedPhoto): FitMode =>
  fitMode(photo.image.naturalWidth, photo.image.naturalHeight, window.innerWidth, window.innerHeight);

/**
 * Full-screen photo with a cross-fade. The photo is never guessed at or cropped on purpose: it is
 * shown whole, centred over a stretched, blurred copy of itself, and only fills the screen when it
 * already has the screen's shape (or is a vertical photo on an upright phone). The image behind
 * the glass is shared with it.
 */
export function Backdrop({ src, alt = '', children }: BackdropProps) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const current = layers.length ? layers[layers.length - 1] : null;

  // Object URLs of photos that left the screen are freed.
  const live = useRef<PreparedPhoto[]>([]);
  useEffect(() => {
    const keep = layers.map((l) => l.photo);
    live.current.filter((p) => keep.indexOf(p) < 0).forEach((p) => p.dispose());
    live.current = keep;
  }, [layers]);
  useEffect(() => () => live.current.forEach((p) => p.dispose()), []);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    loadImage(img, src)
      .then(() => preparePhoto(img))
      .then((photo) => {
        if (cancelled) return photo.dispose();
        // Keep the previous layer underneath while the new one fades in.
        setLayers((prev) => [...prev.slice(-1), { id: nextId++, photo, mode: modeFor(photo) }]);
      })
      .catch(() => {
        /* unreadable image: keep the current one */
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  // Device turned / window resized: re-layout the current photo for the new screen shape.
  const currentPhoto = current?.photo ?? null;
  useEffect(() => {
    if (!currentPhoto) return;
    let timer = 0;
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const mode = modeFor(currentPhoto);
        setLayers((prev) => prev.map((l) => (l.photo === currentPhoto && l.mode !== mode ? { ...l, mode } : l)));
      }, RESIZE_DEBOUNCE_MS);
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [currentPhoto]);

  // Glass samples what is behind it: the photo itself when it fills the screen,
  // the blurred background when the photo is letterboxed (the widgets sit in the corners).
  const shared = useMemo(() => {
    if (!current) return null;
    return current.mode === 'cover'
      ? { image: current.photo.image, focus: DEFAULT_FOCUS }
      : { image: current.photo.blur, focus: DEFAULT_FOCUS };
  }, [current]);

  return (
    <BackdropContext.Provider value={shared}>
      <div className={styles.backdrop} aria-hidden={alt ? undefined : true}>
        {/* background-size + background-position is the same math as object-fit/object-position,
            and also works on Safari < 10 (iPad 2), which has no object-fit. */}
        {layers.map((l, i) => {
          const label = i === layers.length - 1 ? alt : '';
          const a11y = { role: label ? 'img' : undefined, 'aria-label': label || undefined };
          return l.mode === 'cover' ? (
            <div
              key={l.id}
              {...a11y}
              className={styles.layer}
              style={{ backgroundImage: cssUrl(l.photo.image.src) }}
            />
          ) : (
            <div key={l.id} className={`${styles.layer} ${styles.letterbox}`}>
              <div className={styles.blur} style={{ backgroundImage: cssUrl(l.photo.blur.src) }} />
              <div {...a11y} className={styles.whole} style={{ backgroundImage: cssUrl(l.photo.image.src) }} />
            </div>
          );
        })}
        <div className={styles.vignette} />
      </div>
      {children}
    </BackdropContext.Provider>
  );
}
