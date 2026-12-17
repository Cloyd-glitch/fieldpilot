import { describe, expect, it } from 'vitest';
import { en } from './en.js';
import { fil } from './fil.js';
import {
  formatCentavos,
  formatDateKey,
  formatDateTime,
  formatTime,
  t,
  zonedWallTimeToIso,
} from './index.js';

describe('i18n dictionary integrity', () => {
  it('has no empty strings in en', () => {
    for (const [key, value] of Object.entries(en)) {
      if (typeof value === 'string') {
        expect(value.trim(), `en["${key}"] must not be empty`).not.toBe('');
      } else {
        if (value.zero !== undefined) {
          expect(value.zero.trim(), `en["${key}"].zero must not be empty`).not.toBe('');
        }
        expect(value.one.trim(), `en["${key}"].one must not be empty`).not.toBe('');
        expect(value.other.trim(), `en["${key}"].other must not be empty`).not.toBe('');
      }
    }
  });

  it('has no keys in fil that do not exist in en', () => {
    const enKeys = new Set(Object.keys(en));
    for (const key of Object.keys(fil)) {
      expect(enKeys.has(key), `fil contains unknown key "${key}"`).toBe(true);
    }
  });

  it('falls back to English when a Filipino key is missing', () => {
    expect(t('bookings.title', undefined, 'fil')).toBe(en['bookings.title']);
    expect(t('nav.bookings', undefined, 'fil')).toBe('Mga Booking');
  });

  it('interpolates placeholders and selects plural forms', () => {
    expect(t('common.timezoneNote', { timezone: 'Asia/Manila' })).toBe(
      'Times shown in Asia/Manila',
    );
    expect(t('bookings.count', { count: 0 })).toBe('No bookings');
    expect(t('bookings.count', { count: 1 })).toBe('1 booking');
    expect(t('bookings.count', { count: 3 })).toBe('3 bookings');
    expect(t('bookings.count', { count: 3 }, 'fil')).toBe('3 na booking');
  });
});

describe('en-PH formatters', () => {
  it('formats timestamps in the business time zone regardless of machine TZ', () => {
    const utc = '2026-12-16T02:30:00.000Z'; // 10:30 AM in Asia/Manila (+08:00)
    expect(formatTime(utc, 'Asia/Manila')).toMatch(/10:30\s*AM/);
    expect(formatDateTime(utc, 'Asia/Manila')).toMatch(/Dec\s+16,\s+2026.*10:30\s*AM/);
    expect(formatDateKey(utc, 'Asia/Manila')).toBe('2026-12-16');
    expect(zonedWallTimeToIso('2026-12-16', '10:30', 'Asia/Manila')).toBe(
      '2026-12-16T02:30:00.000Z',
    );
  });

  it('formats integer centavos in PHP using en-PH', () => {
    expect(formatCentavos(125000)).toBe('₱1,250.00');
    expect(formatCentavos(0)).toBe('₱0.00');
    expect(() => formatCentavos(12.5)).toThrow();
  });
});
