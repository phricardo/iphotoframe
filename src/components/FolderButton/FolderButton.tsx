import { LiquidGlass } from '../LiquidGlass/LiquidGlass';
import styles from './FolderButton.module.css';

interface FolderButtonProps {
  folderName: string;
  caption: string;
  onClick: () => void;
  /** Fades the button out (it comes back on hover / focus / activity). */
  hidden?: boolean;
  /** Hidden by the user (clean photo): stays hidden even on hover. */
  off?: boolean;
}

export function FolderButton({ folderName, caption, onClick, hidden = false, off = false }: FolderButtonProps) {
  const classes = [styles.wrap, hidden && styles.hidden, off && styles.off].filter(Boolean).join(' ');
  return (
    <div className={classes} aria-hidden={off || undefined}>
      <LiquidGlass
        as="button"
        radius={999}
        refraction={9}
        rgbSplit={1.4}
        className={styles.button}
        onClick={onClick}
        title={`${caption} — clique para trocar a pasta`}
        aria-label={`Trocar pasta (atual: ${folderName})`}
      >
        <span className={styles.inner}>
          <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true">
            <path
              d="M3 7.5A2.5 2.5 0 0 1 5.5 5h3.6l2 2.2h7.4A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </svg>
          <span className={styles.label}>{folderName}</span>
        </span>
      </LiquidGlass>
      <p className={styles.caption}>{caption}</p>
    </div>
  );
}
