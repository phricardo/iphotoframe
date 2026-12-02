// Fixed pt-BR tables instead of Intl.DateTimeFormat: Safari 9 (iPad 2) has no Intl,
// and the output is identical to Intl's pt-BR on every browser.
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const pad2 = (n: number) => (n < 10 ? '0' : '') + n;

export interface DateParts {
  weekday: string;
  day: string;
  month: string;
  year: string;
  time: string;
  iso: string;
}

// `d` is a São Paulo wall-clock Date (see lib/clock.ts): only its UTC getters are read.
export function formatDateParts(d: Date): DateParts {
  const time = `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}`;
  return {
    weekday: WEEKDAYS[d.getUTCDay()],
    day: String(d.getUTCDate()),
    month: MONTHS[d.getUTCMonth()],
    year: String(d.getUTCFullYear()),
    time,
    // Local date-time (São Paulo), valid for <time dateTime>.
    iso: `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}T${time}`,
  };
}

export function dayKey(d: Date): string {
  return `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
}

/** 'YYYY-MM-DD' of a wall-clock Date, same format as the server's `date` (server/clock.mjs). */
export function isoDate(d: Date): string {
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}
