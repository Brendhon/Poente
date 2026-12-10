import { differenceInCalendarDays, format } from 'date-fns';
import { getDateFnsLocale } from '@/shared/i18n/formatting';
import { getActiveLocale, i18next } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export function formatLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Parses YYYY-MM-DD in local time; never use new Date(iso) which shifts UTC-3 dates back a day. */
export function parseIsoDate(iso: string): Date | null {
  const match = ISO_DATE_PATTERN.exec(iso.trim());
  if (!match) {
    return null;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);

  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }
  return parsed;
}

export function getTripDurationDays(startDate: string, endDate: string): number {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (!start || !end) {
    return 1;
  }
  return Math.max(1, differenceInCalendarDays(end, start) + 1);
}

export function formatTripDuration(days: number, locale: AppLocale = getActiveLocale()): string {
  return i18next.getFixedT(locale, 'trips')('trip.duration', { count: days });
}

export function formatTripDateRange(
  startDate: string,
  endDate: string,
  locale: AppLocale = getActiveLocale(),
): string {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (!start || !end) {
    return `${startDate} – ${endDate}`;
  }

  const dateLocale = getDateFnsLocale(locale);
  const fullPattern = locale === 'en' ? 'MMM d, yyyy' : 'd MMM yyyy';
  const monthDayPattern = locale === 'en' ? 'MMM d' : 'd MMM';

  if (startDate === endDate) {
    return format(start, fullPattern, { locale: dateLocale });
  }

  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();

  if (sameMonth) {
    return locale === 'en'
      ? `${format(start, monthDayPattern, { locale: dateLocale })} – ${format(end, 'd, yyyy', { locale: dateLocale })}`
      : `${format(start, 'd', { locale: dateLocale })} – ${format(end, fullPattern, { locale: dateLocale })}`;
  }

  if (sameYear) {
    return `${format(start, monthDayPattern, { locale: dateLocale })} – ${format(end, fullPattern, { locale: dateLocale })}`;
  }

  return `${format(start, fullPattern, { locale: dateLocale })} – ${format(end, fullPattern, { locale: dateLocale })}`;
}
