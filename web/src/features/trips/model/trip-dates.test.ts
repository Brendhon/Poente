import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import {
  formatLocalIsoDate,
  formatTripDateRange,
  formatTripDuration,
  getTripDurationDays,
  parseIsoDate,
} from './trip-dates';

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

describe('trip-dates', () => {
  it('formats local date without UTC shift', () => {
    const lateEvening = new Date(2027, 2, 10, 23, 45, 0);
    expect(formatLocalIsoDate(lateEvening)).toBe('2027-03-10');
  });

  it('parses valid ISO local dates and rejects invalid calendar dates', () => {
    const parsed = parseIsoDate('2027-03-10');
    expect(parsed).not.toBeNull();
    expect(parsed?.getFullYear()).toBe(2027);
    expect(parsed?.getMonth()).toBe(2);
    expect(parsed?.getDate()).toBe(10);

    expect(parseIsoDate('2027-02-30')).toBeNull();
    expect(parseIsoDate('10/03/2027')).toBeNull();
  });

  it('computes inclusive duration days and pt-BR labels', () => {
    expect(getTripDurationDays('2027-03-10', '2027-03-10')).toBe(1);
    expect(getTripDurationDays('2027-03-10', '2027-03-20')).toBe(11);
    expect(formatTripDuration(1)).toBe('1 dia');
    expect(formatTripDuration(11)).toBe('11 dias');
  });

  it('formats same-day, same-month, same-year, and cross-year date ranges in pt-BR and en', () => {
    expect(formatTripDateRange('2027-03-10', '2027-03-10', 'pt-BR')).toBe('10 mar 2027');
    expect(formatTripDateRange('2027-03-10', '2027-03-20', 'pt-BR')).toBe('10 – 20 mar 2027');
    expect(formatTripDateRange('2027-03-28', '2027-04-04', 'pt-BR')).toBe('28 mar – 4 abr 2027');
    expect(formatTripDateRange('2026-12-28', '2027-01-04', 'pt-BR')).toBe(
      '28 dez 2026 – 4 jan 2027',
    );

    expect(formatTripDateRange('2027-03-10', '2027-03-10', 'en')).toBe('Mar 10, 2027');
    expect(formatTripDateRange('2027-03-10', '2027-03-20', 'en')).toBe('Mar 10 – 20, 2027');
    expect(formatTripDateRange('2027-03-28', '2027-04-04', 'en')).toBe('Mar 28 – Apr 4, 2027');
    expect(formatTripDateRange('2026-12-28', '2027-01-04', 'en')).toBe(
      'Dec 28, 2026 – Jan 4, 2027',
    );

    applyLocale('en');
    expect(formatTripDateRange('2027-03-10', '2027-03-10')).toBe('Mar 10, 2027');
  });
});
