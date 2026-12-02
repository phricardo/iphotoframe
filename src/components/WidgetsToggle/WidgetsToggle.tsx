import { useEffect, useState } from 'react';
import { LiquidGlass } from '../LiquidGlass/LiquidGlass';
import styles from './WidgetsToggle.module.css';

/** Touch screens say "Toque", mouse screens say "Clique". */
const TAP = typeof window !== 'undefined' && 'ontouchstart' in window ? 'Toque' : 'Clique';

/** How long the "tap to show" hint stays after hiding the widgets. */
const HINT_MS = 15000;

interface WidgetsToggleProps {
  /** widgets are hidden (clean photo) */
  hidden: boolean;
  /** no recent activity */
  idle: boolean;
  onToggle: () => void;
  /** changes every time the widgets are hidden, to replay the hint */
  hintKey: number;
  /** draws another photo for today; omitted when there is no other photo */
  onReroll?: () => void;
  rerolling?: boolean;
  /** turns today's photo 90° clockwise on disk; omitted when not possible */
  onRotate?: () => void;
  rotating?: boolean;
  /** why the last turn failed */
  rotateError?: string | null;
}

function RotateIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg className={spinning ? `${styles.icon} ${styles.spin}` : styles.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShuffleIcon({ spinning }: { spinning: boolean }) {
  return (
    <svg className={spinning ? `${styles.icon} ${styles.spin}` : styles.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8c1.1 1.6 2.3 2.6 4.3 2.6H21M3 17h3.5c1.4 0 2.4-.5 3.2-1.3M13.3 8.3c.8-.8 1.8-1.3 3.2-1.3H21M18 4l3 3-3 3M18 14l3 3-3 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4 4l16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Buttons in the bottom-right corner, shown only while the widgets are visible: "Girar" turns today's
 * photo (fixed on the server's disk), "Outra foto" draws another photo for today, "Esconder" hides the
 * widgets (tapping the photo does the same). Once hidden, the screen is just the photo; a hint explains
 * for a few seconds that tapping brings the widgets back.
 */
export function WidgetsToggle({
  hidden,
  idle,
  onToggle,
  hintKey,
  onReroll,
  rerolling = false,
  onRotate,
  rotating = false,
  rotateError = null,
}: WidgetsToggleProps) {
  const [hintOn, setHintOn] = useState(false);

  useEffect(() => {
    if (hintKey === 0) return;
    setHintOn(true);
    const id = window.setTimeout(() => setHintOn(false), HINT_MS);
    return () => window.clearTimeout(id);
  }, [hintKey]);

  return (
    <>
      {!hidden && (
        <div className={idle ? `${styles.wrap} ${styles.resting}` : styles.wrap}>
          {onRotate && (
            <LiquidGlass
              as="button"
              radius={999}
              refraction={9}
              rgbSplit={1.4}
              className={styles.button}
              onClick={onRotate}
              disabled={rotating}
              title="Foto deitada? Gira 90° no sentido horário e corrige o arquivo no HD"
              aria-label="Girar a foto 90 graus no sentido horário"
              aria-busy={rotating || undefined}
            >
              <span className={styles.inner}>
                <RotateIcon spinning={rotating} />
                <span className={styles.label}>{rotating ? 'Girando…' : 'Girar'}</span>
              </span>
            </LiquidGlass>
          )}
          {onReroll && (
            <LiquidGlass
              as="button"
              radius={999}
              refraction={9}
              rgbSplit={1.4}
              className={styles.button}
              onClick={onReroll}
              disabled={rerolling}
              title="Não gostou? Sorteia outra foto para hoje (ou puxe a tela para baixo)"
              aria-label="Sortear outra foto para hoje"
              aria-busy={rerolling || undefined}
            >
              <span className={styles.inner}>
                <ShuffleIcon spinning={rerolling} />
                <span className={styles.label}>{rerolling ? 'Sorteando…' : 'Outra foto'}</span>
              </span>
            </LiquidGlass>
          )}
          <LiquidGlass
            as="button"
            radius={999}
            refraction={9}
            rgbSplit={1.4}
            className={styles.button}
            onClick={onToggle}
            title={`Esconder data e botões (ou ${TAP.toLowerCase()} na foto)`}
            aria-label="Esconder data e botões"
          >
            <span className={styles.inner}>
              <EyeOffIcon />
              <span className={styles.label}>Esconder</span>
            </span>
          </LiquidGlass>
        </div>
      )}

      {rotateError && (
        <p className={styles.error} role="alert">
          {rotateError}
        </p>
      )}

      {hidden && hintOn && (
        <p key={hintKey} className={styles.hint} role="status">
          {TAP} na tela para mostrar
        </p>
      )}
    </>
  );
}
