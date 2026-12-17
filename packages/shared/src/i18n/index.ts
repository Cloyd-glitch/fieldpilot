import { en, type DictionaryValue, type PluralForm, type TranslationKey } from './en.js';
import { fil } from './fil.js';

export type Locale = 'en' | 'fil';

const dictionaries = { en, fil } as const;

function isPluralForm(value: DictionaryValue): value is PluralForm {
  return typeof value === 'object' && value !== null && 'one' in value && 'other' in value;
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name: string) => {
    const replacement = params[name];
    return replacement === undefined ? `{${name}}` : String(replacement);
  });
}

/**
 * Looks up a typed translation key, applying plural rules (when `params.count`
 * is provided on a plural entry) and `{placeholder}` substitution.
 * Missing `fil` entries fall back to `en`.
 */
export function t(
  key: TranslationKey,
  params?: Record<string, string | number>,
  locale: Locale = 'en',
): string {
  const entry = (dictionaries[locale][key] ?? en[key]) as DictionaryValue;
  if (isPluralForm(entry)) {
    const count = typeof params?.count === 'number' ? params.count : Number(params?.count ?? 0);
    let template = entry.other;
    if (count === 0 && entry.zero !== undefined) {
      template = entry.zero;
    } else if (count === 1) {
      template = entry.one;
    }
    return interpolate(template, params);
  }
  return interpolate(entry, params);
}

const PH_LOCALE = 'en-PH';

/** Formats a UTC/ISO timestamp in the business's configured time zone (R5). */
export function formatDateTime(
  isoOrDate: string | Date,
  timeZone = 'Asia/Manila',
): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat(PH_LOCALE, {
    timeZone,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

/** Formats only the time portion in the business's configured time zone (R5). */
export function formatTime(isoOrDate: string | Date, timeZone = 'Asia/Manila'): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat(PH_LOCALE, {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

/** Returns YYYY-MM-DD in the business's time zone for grouping / date inputs (R5). */
export function formatDateKey(isoOrDate: string | Date, timeZone = 'Asia/Manila'): string {
  const date = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Converts a wall-clock YYYY-MM-DD + HH:mm in `timeZone` into a UTC ISO string (R5). */
export function zonedWallTimeToIso(
  dateYmd: string,
  timeHm: string,
  timeZone = 'Asia/Manila',
): string {
  const [y, m, d] = dateYmd.split('-').map(Number);
  const [hh, mm] = timeHm.split(':').map(Number);
  const wallAsUtc = Date.UTC(y, m - 1, d, hh, mm, 0, 0);

  const tzOffsetAt = (utcMs: number) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(new Date(utcMs));
    const num = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const localAsUtc = Date.UTC(
      num('year'),
      num('month') - 1,
      num('day'),
      num('hour'),
      num('minute'),
      num('second'),
      0,
    );
    return localAsUtc - utcMs;
  };

  const firstOffset = tzOffsetAt(wallAsUtc);
  const exactUtc = wallAsUtc - firstOffset;
  const refinedOffset = tzOffsetAt(exactUtc);
  return new Date(wallAsUtc - refinedOffset).toISOString();
}

/** Formats whole-number centavos into PHP currency using en-PH (R6). */
export function formatCentavos(centavos: number): string {
  if (!Number.isInteger(centavos)) {
    throw new Error(`Expected integer centavos, got ${centavos}`);
  }
  return new Intl.NumberFormat(PH_LOCALE, {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(centavos / 100);
}

export { en, fil };
export type { DictionaryValue, PluralForm, TranslationKey };
