import { formatDateParts } from '../../lib/dateFormat';
import { LiquidGlass } from '../LiquidGlass/LiquidGlass';
import styles from './DateWidget.module.css';

interface DateWidgetProps {
  now: Date;
}

export function DateWidget({ now }: DateWidgetProps) {
  const d = formatDateParts(now);

  return (
    <LiquidGlass as="section" className={styles.widget} radius={30} aria-label="Data e hora">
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
