import type { ProblemKind } from '../model/insights';
import type { Filter } from '../model/search';
import de from './de.json';
import en from './en.json';

export type Key = keyof typeof en;
type Params = Record<string, string | number>;

const TABLES: Record<string, Partial<Record<string, string>>> = { en, de };
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export interface Localizer {
  /** For sorting and numbers. */
  locale: string;
  /** The language of the texts: English if there is no translation. */
  language: string;
  t(key: Key, params?: Params): string;
  plural(
    key:
      | `problem_${ProblemKind}`
      | `filter_${Filter}`
      | 'partial'
      | 'cause_behind'
      | 'cause_maybe'
      | 'active'
      | 'found'
      | 'show_devices',
    count: number,
    params?: Params,
  ): string;
  list(items: string[]): string;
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
export function localizer(wanted: string, timeFormat?: string): Localizer {
  const locale = usable(wanted);
  const table = TABLES[locale.split('-')[0] as string];
  // Dates and relative times contain words, so they use the language of the texts.
  const language = table ? locale : 'en';
  const t = (key: string, params: Params = {}): string =>
    (table?.[key] ?? TABLES.en?.[key] ?? key).replace(/\{(\w+)\}/g, (match, name: string) =>
      String(params[name] ?? match),
    );
  const numbers = new Intl.NumberFormat(locale);
  const percents = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
  const relative = new Intl.RelativeTimeFormat(language, { numeric: 'auto', style: 'short' });
  // The language of the user decides about 12 or 24 hours, even without a translation.
  const hourCycle =
    timeFormat === '24'
      ? 'h23'
      : new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle;
  const dates = new Intl.DateTimeFormat(language, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    ...(timeFormat === '12' ? { hour12: true } : { hourCycle }),
  });
  const lists = new Intl.ListFormat(language);
  const plurals = new Intl.PluralRules(language);
  return {
    locale,
    language,
    t,
    plural: (key, count, params) =>
      t(`${key}_${plurals.select(count) === 'one' ? 'one' : 'other'}`, {
        ...params,
        count: numbers.format(count),
      }),
    list: (items) => lists.format(items),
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
