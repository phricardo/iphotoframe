import { seededPermutation } from './random';

export type CycleKind = 'custom' | 'week' | 'month' | 'quarter' | 'year';

export interface DailyPick {
  /** Index into the (sorted) list of images. */
  index: number;
  cycle: CycleKind;
  /** Identifier of the current period (changes → new random order). */
  periodKey: string;
  /** Position of today inside the period (0-based). */
  dayInPeriod: number;
}

const DAY_MS = 86_400_000;

/** Days since 1970-01-01 using the *local* calendar date (immune to DST). */
function localEpochDay(d: Date): number {
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
}

/** ISO-8601 week: returns { year, week } and weekday 0 = Monday. */
function isoWeek(d: Date): { year: number; week: number; weekday: number } {
  const weekday = (d.getDay() + 6) % 7;
  const thursday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - weekday + 3);
  const jan1 = new Date(thursday.getFullYear(), 0, 1);
  const week = 1 + Math.floor((localEpochDay(thursday) - localEpochDay(jan1)) / 7);
  return { year: thursday.getFullYear(), week, weekday };
}

export function cycleFor(count: number): CycleKind {
  if (count >= 365) return 'year';
  if (count >= 90) return 'quarter';
  if (count >= 30) return 'month';
  if (count >= 7) return 'week';
  return 'custom';
}

/**
 * Picks the image of the day.
 *
 * The bigger the collection, the longer the cycle without repetition:
 *   < 7  → cycle of N days
 *   7+   → one week   (no repeats Mon–Sun)
 *   30+  → one month
 *   90+  → one quarter
 *   365+ → one year   (repeats only next year, on another random day)
 *
 * Each period gets its own seeded shuffle, so the order changes every cycle
 * and, when N is larger than the cycle, a different subset is shown each time.
 * Pure function: same folder + same date ⇒ same image, no stored state.
 */
export function pickDaily(count: number, date: Date, salt = ''): DailyPick | null {
  if (count <= 0) return null;

  const cycle = cycleFor(count);
  const y = date.getFullYear();
  const m = date.getMonth();
  let periodKey: string;
  let dayInPeriod: number;

  switch (cycle) {
    case 'year': {
      periodKey = `y${y}`;
      dayInPeriod = localEpochDay(date) - localEpochDay(new Date(y, 0, 1));
      break;
    }
    case 'quarter': {
      const q = Math.floor(m / 3);
      periodKey = `y${y}q${q}`;
      dayInPeriod = localEpochDay(date) - localEpochDay(new Date(y, q * 3, 1));
      break;
    }
    case 'month': {
      periodKey = `y${y}m${m}`;
      dayInPeriod = date.getDate() - 1;
      break;
    }
    case 'week': {
      const w = isoWeek(date);
      periodKey = `y${w.year}w${w.week}`;
      dayInPeriod = w.weekday;
      break;
    }
    default: {
      const epoch = localEpochDay(date);
      periodKey = `c${Math.floor(epoch / count)}`;
      dayInPeriod = epoch % count;
    }
  }

  const perm = seededPermutation(count, `${salt}|${count}|${periodKey}`);
  return { index: perm[dayInPeriod % count], cycle, periodKey, dayInPeriod };
}

export const CYCLE_LABEL: Record<CycleKind, string> = {
  custom: 'ciclo curto',
  week: 'semana',
  month: 'mês',
  quarter: 'trimestre',
  year: 'ano',
};
