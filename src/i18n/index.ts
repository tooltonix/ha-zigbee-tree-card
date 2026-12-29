import de from './de.json';
import en from './en.json';

export type Key = keyof typeof en;
type Params = Record<string, string | number>;

const TABLES: Record<string, Partial<Record<string, string>>> = { en, de };
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface Localizer {
  locale: string;
  t(key: Key, params?: Params): string;
  plural(key: 'unanswered', count: number): string;
  number(value: number): string;
  percent(value: number): string;
  relative(then: number, now: number): string;
  dateTime(value: number): string;
}

function usable(language: string): string {
  try {
    return Intl.getCanonicalLocales(language)[0] ?? 'en';
  } catch {
    return 'en';
  }
}

/** `timeFormat` is the Home Assistant profile setting: "12", "24" or anything else. */
export function localizer(language: string, timeFormat?: string): Localizer {
  const locale = usable(language);
  const table = TABLES[locale.split('-')[0] as string];
  const t = (key: string, params: Params = {}): string =>
    (table?.[key] ?? TABLES.en?.[key] ?? key).replace(/\{(\w+)\}/g, (match, name: string) =>
      String(params[name] ?? match),
    );
  const numbers = new Intl.NumberFormat(locale);
  const percents = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  const dates = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    ...(timeFormat === '12' ? { hour12: true } : {}),
    ...(timeFormat === '24' ? { hourCycle: 'h23' as const } : {}),
  });
  const plurals = new Intl.PluralRules(locale);
  return {
    locale,
    t,
    plural: (key, count) =>
      t(`${key}_${plurals.select(count) === 'one' ? 'one' : 'other'}`, {
        count: numbers.format(count),
      }),
    number: (value) => numbers.format(value),
    percent: (value) => percents.format(value / 100),
    relative: (then, now) => {
      const age = Math.max(0, now - then);
      if (age < MINUTE) return relative.format(0, 'second');
      if (age < HOUR) return relative.format(-Math.floor(age / MINUTE), 'minute');
      if (age < DAY) return relative.format(-Math.floor(age / HOUR), 'hour');
      return relative.format(-Math.floor(age / DAY), 'day');
    },
    dateTime: (value) => dates.format(value),
  };
}
