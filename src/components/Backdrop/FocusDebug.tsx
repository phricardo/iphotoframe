import { useEffect, useState } from 'react';
import type { Face, Turn } from '../../lib/faces/detect';
import { containRect, coverRect, facesFor, type FitMode, type Focus } from '../../lib/focus';

/** `?debug=focus` in the URL: draws the detected faces over the photo, to tune or report bad framing. */
export const FOCUS_DEBUG = typeof location !== 'undefined' && /[?&]debug=focus\b/.test(location.search);

interface Props {
  image: HTMLImageElement;
  focus: Focus;
  mode: FitMode;
  turn: Turn;
}

export function FocusDebug({ image, focus, mode, turn }: Props) {
  const [faces, setFaces] = useState<Face[]>([]);
  const [, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    void facesFor(image).then((f) => alive && setFaces(f));
    return () => {
      alive = false;
    };
  }, [image]);

  useEffect(() => {
    const onResize = () => setTick((t) => t + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { naturalWidth: iw, naturalHeight: ih } = image;
  const r =
    mode === 'cover'
      ? coverRect(iw, ih, window.innerWidth, window.innerHeight, focus)
      : containRect(iw, ih, window.innerWidth, window.innerHeight);
  return (
    <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, pointerEvents: 'none' }}>
      {faces.map((f, i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: r.x + (f.x - f.w / 2) * r.w,
            top: r.y + (f.y - f.h / 2) * r.h,
            width: f.w * r.w,
            height: f.h * r.h,
            border: `3px solid ${f.q >= 40 ? '#3f3' : '#fd3'}`,
            color: '#fff',
            font: 'bold 12px sans-serif',
            textShadow: '0 1px 2px #000',
          }}
        >
          {`q${Math.round(f.q)}${f.turn ? ` ↻${f.turn}` : ''}`}
        </div>
      ))}
      <div
        style={{
          position: 'absolute',
          top: 8,
          left: '50%',
          transform: 'translateX(-50%)',
          padding: '4px 10px',
          background: 'rgba(0, 0, 0, 0.6)',
          color: '#fff',
          font: '12px sans-serif',
          borderRadius: 6,
        }}
      >
        {`${faces.length} rosto(s) · ${mode === 'cover' ? `preenche, foco ${Math.round(focus.x * 100)}% ${Math.round(focus.y * 100)}%` : 'inteira + fundo desfocado'}${turn ? ` · girada ${turn}°` : ''} · ${iw}×${ih}`}
      </div>
    </div>
  );
}
