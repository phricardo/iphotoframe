import { LiquidGlass } from '../LiquidGlass/LiquidGlass';
import styles from './WidgetsToggle.module.css';

/** Touch screens say "Toque", mouse screens say "Clique". */
const TAP = typeof window !== 'undefined' && 'ontouchstart' in window ? 'Toque' : 'Clique';

interface WidgetsToggleProps {
  /** widgets are hidden (clean photo) */
  hidden: boolean;
  /** no recent activity */
  idle: boolean;
  onToggle: () => void;
  /** changes every time the widgets are hidden, to replay the hint */
  hintKey: number;
}

function EyeIcon({ off }: { off: boolean }) {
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
      {off && <path d="M4 4l16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />}
    </svg>
  );
}

/**
 * Eye button in the bottom-right corner: hides / shows the widgets. It makes the gesture discoverable
 * (tapping the photo does the same), and a short hint explains how to bring the widgets back.
 */
export function WidgetsToggle({ hidden, idle, onToggle, hintKey }: WidgetsToggleProps) {
  const state = hidden ? (idle ? styles.gone : styles.faint) : idle ? styles.resting : '';
  const label = hidden ? 'Mostrar data e botões' : 'Esconder data e botões';

  return (
    <>
      <div className={`${styles.wrap} ${state}`}>
        <LiquidGlass
          as="button"
          radius={999}
          refraction={9}
          rgbSplit={1.4}
          className={styles.button}
          onClick={onToggle}
          title={`${label} (ou ${TAP.toLowerCase()} na foto)`}
          aria-label={label}
          aria-pressed={hidden}
        >
          <span className={styles.inner}>
            <EyeIcon off={!hidden} />
            {!hidden && <span className={styles.label}>Esconder</span>}
          </span>
        </LiquidGlass>
      </div>

      {hidden && hintKey > 0 && (
        <p key={hintKey} className={styles.hint} role="status">
          {TAP} na tela para mostrar
        </p>
      )}
    </>
  );
}
