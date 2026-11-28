import { useEffect, useState, type ReactNode } from 'react';
import { BackdropContext } from './BackdropContext';
import styles from './Backdrop.module.css';

interface Layer {
  id: number;
  src: string;
}

interface BackdropProps {
  src: string;
  alt?: string;
  children?: ReactNode;
}

let nextId = 0;

/** Full-screen, cover-fitted photo with a cross-fade. Shares the loaded image with glass surfaces. */
export function Backdrop({ src, alt = '', children }: BackdropProps) {
  const [layers, setLayers] = useState<Layer[]>([]);
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    img
      .decode()
      .then(() => {
        if (cancelled) return;
        setImage(img);
        // Keep the previous layer underneath while the new one fades in.
        setLayers((prev) => [...prev.slice(-1), { id: nextId++, src }]);
      })
      .catch(() => {
        /* unreadable image: keep the current one */
      });
    return () => {
      cancelled = true;
    };
  }, [src]);

  return (
    <BackdropContext.Provider value={image}>
      <div className={styles.backdrop} aria-hidden={alt ? undefined : true}>
        {layers.map((l, i) => (
          <img
            key={l.id}
            src={l.src}
            alt={i === layers.length - 1 ? alt : ''}
            className={styles.layer}
            draggable={false}
          />
        ))}
        <div className={styles.vignette} />
      </div>
      {children}
    </BackdropContext.Provider>
  );
}
