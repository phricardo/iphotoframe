import { formatDateParts } from '../../lib/dateFormat';
import { LiquidGlass } from '../LiquidGlass/LiquidGlass';
import styles from './DateWidget.module.css';

interface DateWidgetProps {
  now: Date;
  /** widgets hidden by the user (clean photo) */
  hidden?: boolean;
  /** tapping the widget hides the widgets */
  hideable?: boolean;
}

export function DateWidget({ now, hidden = false, hideable = false }: DateWidgetProps) {
  const d = formatDateParts(now);
  const classes = [styles.widget, hideable && styles.hideable, hidden && styles.hidden].filter(Boolean).join(' ');

  return (
    <LiquidGlass
      as="section"
      className={classes}
      radius={30}
      aria-label="Data e hora"
      aria-hidden={hidden || undefined}
      title={hideable && !hidden ? 'Toque para esconder' : undefined}
      {...(hideable ? { 'data-hideable': '' } : {})}
    >
      <time dateTime={d.iso} className={styles.inner}>
        <span className={styles.weekday}>{d.weekday}</span>
        <span className={styles.row}>
          <span className={styles.day}>{d.day}</span>
          <span className={styles.monthYear}>
            <span>{d.month}</span>
            <span>{d.year}</span>
          </span>
        </span>
        <span className={styles.time}>{d.time}</span>
      </time>
    </LiquidGlass>
  );
}
