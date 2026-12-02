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
 * "Esconder" button in the bottom-right corner, shown only while the widgets are visible: it makes the
 * gesture discoverable (tapping the photo does the same). Once hidden, the screen is just the photo;
 * a hint explains for a few seconds that tapping the screen brings the widgets back.
 */
export function WidgetsToggle({ hidden, idle, onToggle, hintKey }: WidgetsToggleProps) {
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

      {hidden && hintOn && (
        <p key={hintKey} className={styles.hint} role="status">
          {TAP} na tela para mostrar
        </p>
      )}
    </>
  );
}
