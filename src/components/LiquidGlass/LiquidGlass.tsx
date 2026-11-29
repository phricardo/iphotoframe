import {
  createElement,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { useBackdropImage } from '../Backdrop/BackdropContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { DEFAULT_FOCUS } from '../../lib/focus';
import { regionLuminance } from '../../lib/luminance';
import { GlassRenderer } from './glassRenderer';
import styles from './LiquidGlass.module.css';

export interface LiquidGlassProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'button' | 'section' | 'aside' | 'nav' | 'header';
  type?: 'button' | 'submit';
  disabled?: boolean;
  children?: ReactNode;
  /** Corner radius in px. */
  radius?: number;
  /** Tint color (any CSS color without alpha) mixed over the glass. */
  tint?: string;
  /** Tint opacity 0..1. */
  opacity?: number;
  /** Frost blur in px (kept small to preserve detail). */
  blur?: number;
  /** Max refraction displacement at the rim, in px. */
  refraction?: number;
  /** Chromatic RGB separation in px. */
  rgbSplit?: number;
  /** Pointer-driven aberration. */
  interactive?: boolean;
}

const EASE = 0.16;
const SETTLE = 0.002;
/** Relative-luminance thresholds (with hysteresis) for switching to dark text. */
const LIGHT_ABOVE = 0.4;
const DARK_BELOW = 0.3;

/** "255 138 61" + alpha → "rgba(255, 138, 61, 0.12)" (comma syntax works on every browser). */
function tintColor(tint: string, alpha: number): string {
  const [r = 255, g = 255, b = 255] = tint.trim().split(/[\s,]+/).map(Number);
  return `rgba(${r}, ${g}, ${b}, ${Math.min(1, Math.max(0, alpha)).toFixed(3)})`;
}

type Tone = 'dark' | 'light';

export function LiquidGlass({
  as = 'div',
  children,
  className,
  style,
  radius = 28,
  tint = '255 255 255',
  opacity = 0.08,
  blur = 1.5,
  refraction = 14,
  rgbSplit = 1.6,
  interactive = true,
  ...rest
}: LiquidGlassProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<GlassRenderer | null>(null);
  const [optical, setOptical] = useState(false);
  const [tone, setTone] = useState<Tone>('dark');
  const backdrop = useBackdropImage();
  const image = backdrop?.image ?? null;
  const focus = backdrop?.focus ?? DEFAULT_FOCUS;
  const backdropRef = useRef(backdrop);
  backdropRef.current = backdrop;
  const reducedMotion = useReducedMotion();

  /** Picks dark or light foreground from the backdrop behind this surface. */
  const measureTone = useCallback(() => {
    const el = rootRef.current;
    const bg = backdropRef.current;
    if (!el || !bg) return;
    const lum = regionLuminance(bg.image, el.getBoundingClientRect(), bg.focus);
    if (lum == null) return;
    setTone((prev) => (prev === 'dark' ? (lum > LIGHT_ABOVE ? 'light' : 'dark') : lum < DARK_BELOW ? 'dark' : 'light'));
  }, []);

  // Live animation state lives in a ref so pointer moves never re-render React.
  const anim = useRef({
    px: 0.5,
    py: 0.5,
    tx: 0.5,
    ty: 0.5,
    intensity: 0,
    target: 0,
    frame: 0,
  });
  const params = useRef({ radius, refraction, rgbSplit, blur });
  params.current = { radius, refraction, rgbSplit, blur };

  const draw = useCallback(() => {
    const el = rootRef.current;
    const r = rendererRef.current;
    if (!el || !r?.ready) return;
    const rect = el.getBoundingClientRect();
    const a = anim.current;
    const p = params.current;
    r.render({
      width: rect.width,
      height: rect.height,
      originX: rect.left,
      originY: rect.top,
      radius: p.radius,
      refraction: p.refraction,
      rgbSplit: p.rgbSplit,
      blur: p.blur,
      pointerX: a.px,
      pointerY: a.py,
      intensity: a.intensity,
    });
    el.style.setProperty('--glass-mx', `${(a.px * 100).toFixed(2)}%`);
    el.style.setProperty('--glass-my', `${(a.py * 100).toFixed(2)}%`);
    el.style.setProperty('--glass-glow', a.intensity.toFixed(3));
    el.style.setProperty('--glass-glow-color', `rgba(255, 255, 255, ${(0.14 * a.intensity).toFixed(4)})`);
    el.style.setProperty('--glass-glow-color-light', `rgba(255, 255, 255, ${(0.18 * a.intensity).toFixed(4)})`);
  }, []);

  /** One rAF at a time; keeps going only while the effect is still easing. */
  const schedule = useCallback(() => {
    const a = anim.current;
    if (a.frame) return;
    a.frame = requestAnimationFrame(() => {
      a.frame = 0;
      a.px += (a.tx - a.px) * EASE * 2;
      a.py += (a.ty - a.py) * EASE * 2;
      a.intensity += (a.target - a.intensity) * EASE;
      const moving =
        Math.abs(a.target - a.intensity) > SETTLE || Math.abs(a.tx - a.px) > SETTLE || Math.abs(a.ty - a.py) > SETTLE;
      if (!moving) {
        a.intensity = a.target;
        a.px = a.tx;
        a.py = a.ty;
      }
      draw();
      if (moving) schedule();
    });
  }, [draw]);

  // Create / dispose the WebGL renderer.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      rendererRef.current = new GlassRenderer(canvas);
    } catch {
      rendererRef.current = null; // CSS fallback
      setOptical(false);
      return;
    }
    const a = anim.current;
    return () => {
      if (a.frame) cancelAnimationFrame(a.frame);
      a.frame = 0;
      rendererRef.current?.dispose();
      rendererRef.current = null;
    };
  }, []);

  // Upload the backdrop whenever it changes.
  useEffect(() => {
    measureTone(); // independent of WebGL, so the CSS fallback adapts too
    const r = rendererRef.current;
    if (!r || !image) return;
    try {
      r.setImage(image);
      setOptical(r.ready);
      draw();
    } catch {
      setOptical(false);
    }
  }, [image, draw, measureTone]);

  // The photo was re-framed (new photo or new screen shape): keep glass and tone aligned with it.
  useEffect(() => {
    rendererRef.current?.setFocus(focus);
    draw();
    measureTone();
  }, [focus, draw, measureTone]);

  // Re-render on demand when geometry changes.
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onGeometry = () => {
      draw();
      measureTone();
    };
    // ResizeObserver is missing on Safari < 13.1; the window resize listener still covers rotation.
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onGeometry) : null;
    ro?.observe(el);
    window.addEventListener('resize', onGeometry);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onGeometry);
    };
  }, [draw, measureTone]);

  // Redraw after any prop change that affects the shader.
  useEffect(() => {
    draw();
  }, [radius, refraction, rgbSplit, blur, draw]);

  // Pointer-driven aberration.
  const pointerEnabled = interactive && !reducedMotion;
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const a = anim.current;
    if (!pointerEnabled) {
      a.target = 0;
      a.intensity = 0;
      a.tx = a.px = 0.5;
      a.ty = a.py = 0.5;
      draw();
      return;
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const rect = el.getBoundingClientRect();
      a.tx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      a.ty = Math.min(1, Math.max(0, (e.clientY - rect.top) / rect.height));
      a.target = 1;
      schedule();
    };
    const onLeave = () => {
      a.target = 0;
      schedule();
    };
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('pointercancel', onLeave);
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('pointercancel', onLeave);
    };
  }, [pointerEnabled, schedule, draw]);

  // Ready-made rgba() colours: Safari < 12 (iPad 2) cannot parse `rgb(var(--tint) / alpha)`.
  const vars = {
    '--glass-radius': `${radius}px`,
    '--glass-tint': tint,
    '--glass-opacity': opacity,
    '--glass-blur': `${blur}px`,
    '--glass-bg': tintColor(tint, opacity),
    '--glass-bg-light': tintColor(tint, opacity + 0.08),
    '--glass-bg-fallback': tintColor(tint, opacity + 0.1),
    ...style,
  } as CSSProperties;

  const classes = [
    styles.glass,
    optical ? styles.optical : styles.fallback,
    tone === 'light' && styles.light,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return createElement(
    as,
    {
      ...rest,
      'data-tone': tone,
      ref: rootRef,
      className: classes,
      style: vars,
      ...(as === 'button' ? { type: rest.type ?? 'button' } : {}),
    },
    <canvas ref={canvasRef} className={styles.optics} aria-hidden="true" />,
    <span className={styles.surface} aria-hidden="true" />,
    <span className={styles.content}>{children}</span>,
  );
}
