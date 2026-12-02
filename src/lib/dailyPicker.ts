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
  /** Number of days in the period. */
  periodLength: number;
  /** Seeded order of the period: day d shows image perm[d % count]. */
  perm: number[];
}

const DAY_MS = 86_400_000;

// Dates here are São Paulo wall-clock Dates (see lib/clock.ts): only UTC getters are read,
// so the result never depends on the device time zone.

/** Days since 1970-01-01 of the wall-clock calendar date. */
function localEpochDay(d: Date): number {
  return Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) / DAY_MS);
}

const utcDate = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));

/** ISO-8601 week: returns { year, week } and weekday 0 = Monday. */
function isoWeek(d: Date): { year: number; week: number; weekday: number } {
  const weekday = (d.getUTCDay() + 6) % 7;
  const thursday = utcDate(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - weekday + 3);
  const jan1 = utcDate(thursday.getUTCFullYear(), 0, 1);
  const week = 1 + Math.floor((localEpochDay(thursday) - localEpochDay(jan1)) / 7);
  return { year: thursday.getUTCFullYear(), week, weekday };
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
 * `date` is a São Paulo wall-clock Date (lib/clock.ts): the image changes at São Paulo midnight.
 */
export function pickDaily(count: number, date: Date, salt = ''): DailyPick | null {
  if (count <= 0) return null;

  const cycle = cycleFor(count);
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth();
  let periodKey: string;
  let dayInPeriod: number;
  let periodLength: number;

  switch (cycle) {
    case 'year': {
      periodKey = `y${y}`;
      const start = localEpochDay(utcDate(y, 0, 1));
      dayInPeriod = localEpochDay(date) - start;
      periodLength = localEpochDay(utcDate(y + 1, 0, 1)) - start;
      break;
    }
    case 'quarter': {
      const q = Math.floor(m / 3);
      periodKey = `y${y}q${q}`;
      const start = localEpochDay(utcDate(y, q * 3, 1));
      dayInPeriod = localEpochDay(date) - start;
      periodLength = localEpochDay(utcDate(y, q * 3 + 3, 1)) - start;
      break;
    }
    case 'month': {
      periodKey = `y${y}m${m}`;
      dayInPeriod = date.getUTCDate() - 1;
      periodLength = utcDate(y, m + 1, 0).getUTCDate();
      break;
    }
    case 'week': {
      const w = isoWeek(date);
      periodKey = `y${w.year}w${w.week}`;
      dayInPeriod = w.weekday;
      periodLength = 7;
      break;
    }
    default: {
      const epoch = localEpochDay(date);
      periodKey = `c${Math.floor(epoch / count)}`;
      dayInPeriod = epoch % count;
      periodLength = count;
    }
  }

  const perm = seededPermutation(count, `${salt}|${count}|${periodKey}`);
  return { index: perm[dayInPeriod % count], cycle, periodKey, dayInPeriod, periodLength, perm };
}

/**
 * Draws another image for today, at random (the user did not like today's one).
 * Prefers, in order: images not scheduled on any day of the current period and not skipped today
 * (so "no repeats in the period" still holds), then any image not skipped today, then any image
 * but the current one. Null when there is no other image.
 */
export function pickAnother(pick: DailyPick, count: number, current: number, skipped: Set<number>): number | null {
  const scheduled = new Set<number>();
  for (let d = 0; d < Math.min(pick.periodLength, count); d++) scheduled.add(pick.perm[d % count]);

  const free: number[] = [];
  const notSkipped: number[] = [];
  const others: number[] = [];
  for (let i = 0; i < count; i++) {
    if (i === current) continue;
    others.push(i);
    if (skipped.has(i)) continue;
    notSkipped.push(i);
    if (!scheduled.has(i)) free.push(i);
  }
  const pool = free.length ? free : notSkipped.length ? notSkipped : others;
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}

export const CYCLE_LABEL: Record<CycleKind, string> = {
  custom: 'ciclo curto',
  week: 'semana',
  month: 'mês',
  quarter: 'trimestre',
  year: 'ano',
};
