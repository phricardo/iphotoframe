import { LiquidGlass } from '../LiquidGlass/LiquidGlass';
import styles from './WelcomePanel.module.css';

interface WelcomePanelProps {
  pendingName: string | null;
  error: string | null;
  loading: boolean;
  onChoose: () => void;
  onResume: () => void;
}

export function WelcomePanel({ pendingName, error, loading, onChoose, onResume }: WelcomePanelProps) {
  return (
    <div className={styles.center}>
      <LiquidGlass as="section" radius={36} refraction={22} rgbSplit={2.2} className={styles.panel} aria-labelledby="welcome-title">
        <div className={styles.inner}>
          <h1 id="welcome-title" className={styles.title}>
            iPhotoFrame
          </h1>
          <p className={styles.text}>
            Escolha uma pasta de imagens. Todo dia uma foto diferente aparece aqui — sem repetir dentro da semana, do
            mês, do trimestre ou do ano, conforme quantas fotos a pasta tiver.
          </p>

          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}

          <div className={styles.actions}>
            {pendingName && (
              <LiquidGlass as="button" radius={999} refraction={8} opacity={0.18} className={styles.action} onClick={onResume}>
                <span className={styles.actionLabel}>Continuar com “{pendingName}”</span>
              </LiquidGlass>
            )}
            <LiquidGlass
              as="button"
              radius={999}
              refraction={8}
              tint="255 138 61"
              opacity={pendingName ? 0.12 : 0.32}
              className={styles.action}
              onClick={onChoose}
              disabled={loading}
            >
              <span className={styles.actionLabel}>{pendingName ? 'Escolher outra pasta' : 'Escolher pasta'}</span>
            </LiquidGlass>
          </div>
        </div>
      </LiquidGlass>
    </div>
  );
}
