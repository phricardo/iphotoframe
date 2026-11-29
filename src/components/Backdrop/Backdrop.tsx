import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { computeFocus, objectPosition, type Focus } from '../../lib/focus';
import { BackdropContext } from './BackdropContext';
import styles from './Backdrop.module.css';

interface Layer {
  id: number;
  src: string;
  focus: Focus;
}

interface BackdropProps {
  src: string;
  alt?: string;
  children?: ReactNode;
}

let nextId = 0;

/** Re-frame only when the screen shape changes, not on every pixel of a resize. */
const RESIZE_DEBOUNCE_MS = 200;

/**
 * Full-screen, cover-fitted photo with a cross-fade. Each photo is framed automatically
 * (so heads are not cut off) and the image + framing are shared with glass surfaces.
 */
export function Backdrop({ src, alt = '', children }: BackdropProps) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    img
      .decode()
      .then(() => computeFocus(img, window.innerWidth, window.innerHeight))
      .then((f) => {
        if (cancelled) return;
        setImage(img);
        setFocus(f);
        // Keep the previous layer underneath while the new one fades in.
        setLayers((prev) => [...prev.slice(-1), { id: nextId++, src, focus: f }]);
      })
      .catch(() => {
        /* unreadable image: keep the current one */
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  // Window turned / resized: re-frame the current photo for the new screen shape.
  useEffect(() => {
    if (!image) return;
    let timer = 0;
    let alive = true;
    let aspect = (window.innerWidth / window.innerHeight).toFixed(2);
    const onResize = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(async () => {
        const next = (window.innerWidth / window.innerHeight).toFixed(2);
        if (next === aspect) return;
        aspect = next;
        const f = await computeFocus(image, window.innerWidth, window.innerHeight);
        if (!alive) return; // the photo changed meanwhile
        setFocus(f);
        setLayers((prev) => prev.map((l, i) => (i === prev.length - 1 ? { ...l, focus: f } : l)));
      }, RESIZE_DEBOUNCE_MS);
    };
    window.addEventListener('resize', onResize);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.removeEventListener('resize', onResize);
    };
  }, [image]);

  const shared = useMemo(() => (image && focus ? { image, focus } : null), [image, focus]);

  return (
    <BackdropContext.Provider value={shared}>
      <div className={styles.backdrop} aria-hidden={alt ? undefined : true}>
        {layers.map((l, i) => (
          <img
            key={l.id}
            src={l.src}
            alt={i === layers.length - 1 ? alt : ''}
            className={styles.layer}
            style={{ objectPosition: objectPosition(l.focus) }}
            draggable={false}
          />
        ))}
        <div className={styles.vignette} />
      </div>
      {children}
    </BackdropContext.Provider>
  );
}
