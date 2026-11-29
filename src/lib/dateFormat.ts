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

export function formatDateParts(d: Date): DateParts {
  return {
    weekday: WEEKDAYS[d.getDay()],
    day: String(d.getDate()),
    month: MONTHS[d.getMonth()],
    year: String(d.getFullYear()),
    time: `${pad2(d.getHours())}:${pad2(d.getMinutes())}`,
    iso: d.toISOString(),
  };
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
