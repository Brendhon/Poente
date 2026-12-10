import { format } from 'date-fns';
import { trips as source } from '@/shared/i18n/catalogs/pt-BR/trips';
import { getDateFnsLocale, getIntlLocale } from '@/shared/i18n/formatting';
import { getActiveLocale, i18next } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import type { ActivityDto, PlacePriceRangeDto, ScheduledActivityDto } from '../api/activities-api';
import { parseIsoDate } from './trip-dates';

export function formatDurationMinutes(
  minutes: number,
  locale: AppLocale = getActiveLocale(),
): string {
  const t = i18next.getFixedT(locale, 'trips');
  const rounded = Number.isFinite(minutes) && minutes > 0 ? Math.round(minutes) : 0;
  const hours = Math.floor(rounded / 60);
  const remainder = rounded % 60;

  if (hours === 0) return t('time.durationMinutes', { minutes: remainder });
  if (remainder === 0) return t('time.durationHours', { hours });
  return t('time.durationHoursMinutes', { hours, minutes: remainder });
}

export function formatItineraryDayHeading(
  dateIso: string,
  locale: AppLocale = getActiveLocale(),
): {
  shortLabel: string;
  fullLabel: string;
} {
  const parsed = parseIsoDate(dateIso);
  if (!parsed) {
    return { shortLabel: dateIso, fullLabel: dateIso };
  }
  const dateLocale = getDateFnsLocale(locale);
  const shortPattern = locale === 'en' ? 'MMM d' : 'd MMM';
  const fullPattern = locale === 'en' ? 'EEEE, MMMM d' : "EEEE, d 'de' MMMM";
  return {
    shortLabel: format(parsed, shortPattern, { locale: dateLocale }),
    fullLabel: format(parsed, fullPattern, { locale: dateLocale }),
  };
}

export function formatActivityTime(time: string, locale: AppLocale = getActiveLocale()): string {
  const parts = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(time);
  if (!parts) return time;
  return format(new Date(2000, 0, 1, Number(parts[1]), Number(parts[2])), 'p', {
    locale: getDateFnsLocale(locale),
  });
}

export function formatActivityTimeRange(
  startTime: string | null,
  endTime: string | null,
  locale: AppLocale = getActiveLocale(),
): string {
  const t = i18next.getFixedT(locale, 'trips');
  if (!startTime) return t('time.noTime');
  const start = formatActivityTime(startTime, locale);
  if (!endTime) return t('time.from', { time: start });
  return `${start} – ${formatActivityTime(endTime, locale)}`;
}

export function getBannerDayRoleLabel(
  activity: Pick<ActivityDto, 'type' | 'startDate' | 'endDate'>,
  dayDate: string,
  locale: AppLocale = getActiveLocale(),
): string {
  const t = i18next.getFixedT(locale, 'trips');
  if (activity.endDate > activity.startDate) {
    if (activity.type === 'accommodation') {
      if (dayDate === activity.startDate) {
        return t('time.checkIn');
      }
      if (dayDate === activity.endDate) {
        return t('time.checkOut');
      }
      return t('time.stay');
    }

    if (dayDate === activity.startDate) {
      return t('time.start');
    }
    if (dayDate === activity.endDate) {
      return t('time.end');
    }
    return t('time.ongoing');
  }

  return activity.type === 'accommodation' ? t('time.lodging') : t('time.multiDay');
}

export function resolveConflictingTitles(
  conflictingIds: readonly string[],
  dayTimedItems: readonly ScheduledActivityDto[],
): string[] {
  if (conflictingIds.length === 0) {
    return [];
  }
  const titlesById = new Map(dayTimedItems.map((item) => [item.activity.id, item.activity.title]));
  return conflictingIds
    .map((id) => titlesById.get(id))
    .filter((title): title is string => Boolean(title));
}

/** Warns that opening hours copied from an earlier trip may be outdated; null when they are current. */
export function formatHistoricalHoursNote(
  asOf: string | null | undefined,
  locale: AppLocale = getActiveLocale(),
): string | null {
  const date = asOf ? parseIsoDate(asOf) : null;
  if (!date) {
    return null;
  }
  return i18next.getFixedT(locale, 'trips')('place.historicalHours', {
    date: format(date, 'P', { locale: getDateFnsLocale(locale) }),
  });
}

export function formatPlacePriceLevel(
  priceLevel: string | null,
  priceRange: PlacePriceRangeDto | null,
  locale: AppLocale = getActiveLocale(),
): string | null {
  const t = i18next.getFixedT(locale, 'trips');
  const levelLabel =
    priceLevel && Object.hasOwn(source.placePrice, priceLevel)
      ? t(`placePrice.${priceLevel as keyof typeof source.placePrice}`)
      : null;

  if (priceRange?.startPrice || priceRange?.endPrice) {
    const start = priceRange.startPrice
      ? `${priceRange.startPrice.currencyCode} ${priceRange.startPrice.amount.toLocaleString(getIntlLocale(locale), { maximumFractionDigits: 20 })}`
      : null;
    const end = priceRange.endPrice
      ? `${priceRange.endPrice.currencyCode} ${priceRange.endPrice.amount.toLocaleString(getIntlLocale(locale), { maximumFractionDigits: 20 })}`
      : null;
    const rangeText = start && end ? `${start} – ${end}` : (start ?? end);
    if (rangeText) {
      return levelLabel ? `${levelLabel} (${rangeText})` : rangeText;
    }
  }

  return levelLabel;
}

export function toSafeExternalHref(rawUri: string | null | undefined): string | null {
  if (!rawUri) {
    return null;
  }
  try {
    const parsed = new URL(rawUri);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}
