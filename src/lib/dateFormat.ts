const LOCALE = 'pt-BR';

const weekdayFmt = new Intl.DateTimeFormat(LOCALE, { weekday: 'long' });
const monthFmt = new Intl.DateTimeFormat(LOCALE, { month: 'long' });
const timeFmt = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit' });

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
    weekday: weekdayFmt.format(d).replace('-feira', ''),
    day: String(d.getDate()),
    month: monthFmt.format(d),
    year: String(d.getFullYear()),
    time: timeFmt.format(d),
    iso: d.toISOString(),
  };
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}
