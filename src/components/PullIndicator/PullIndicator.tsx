import { PULL_THRESHOLD } from '../../hooks/usePullToReroll';
import styles from './PullIndicator.module.css';

interface PullIndicatorProps {
  /** current pull distance in px (0 = not pulling) */
  distance: number;
  /** a photo is being drawn after a pull */
  busy: boolean;
}

/** Pill that drops from the top while pulling down to draw another photo. */
export function PullIndicator({ distance, busy }: PullIndicatorProps) {
  if (distance <= 0 && !busy) return null;

  const armed = distance >= PULL_THRESHOLD;
  const y = busy ? PULL_THRESHOLD : distance;
  const opacity = busy ? 1 : Math.min(1, distance / PULL_THRESHOLD);
  const text = busy ? 'Sorteando outra foto…' : armed ? 'Solte para sortear outra foto' : 'Puxe para sortear outra foto';
  const transform = `translate3d(0, ${Math.round(y)}px, 0)`;

  return (
    <p
      className={busy ? `${styles.pill} ${styles.busy}` : styles.pill}
      style={{ opacity, WebkitTransform: transform, transform }}
      role="status"
    >
      <span className={armed || busy ? `${styles.arrow} ${styles.armed}` : styles.arrow} aria-hidden="true">
        ↓
      </span>
      {text}
    </p>
  );
}
