import { format } from 'date-fns';
import { getDateFnsLocale } from '@/shared/i18n/formatting';
import { getActiveLocale } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import type { ActivityDto, PlacePriceRangeDto, ScheduledActivityDto } from '../api/activities-api';
import { parseIsoDate } from './trip-dates';

const PRICE_LEVEL_LABELS: Record<string, string> = {
  PRICE_LEVEL_FREE: 'Gratuito',
  PRICE_LEVEL_INEXPENSIVE: 'Econômico',
  PRICE_LEVEL_MODERATE: 'Moderado',
  PRICE_LEVEL_EXPENSIVE: 'Elevado',
  PRICE_LEVEL_VERY_EXPENSIVE: 'Muito elevado',
};

export function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return '0min';
  }
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const remainder = rounded % 60;

  if (hours === 0) {
    return `${remainder}min`;
  }
  if (remainder === 0) {
    return `${hours}h`;
  }
  return `${hours}h ${remainder}min`;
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

export function formatActivityTimeRange(startTime: string | null, endTime: string | null): string {
  if (!startTime) {
    return 'Sem horário fixo';
  }
  if (!endTime) {
    return `A partir das ${startTime}`;
  }
  return `${startTime} – ${endTime}`;
}

export function getBannerDayRoleLabel(
  activity: Pick<ActivityDto, 'type' | 'startDate' | 'endDate'>,
  dayDate: string,
): string {
  if (activity.endDate > activity.startDate) {
    if (activity.type === 'accommodation') {
      if (dayDate === activity.startDate) {
        return 'Check-in';
      }
      if (dayDate === activity.endDate) {
        return 'Check-out';
      }
      return 'Estadia';
    }

    if (dayDate === activity.startDate) {
      return 'Início';
    }
    if (dayDate === activity.endDate) {
      return 'Término';
    }
    return 'Em andamento';
  }

  return activity.type === 'accommodation' ? 'Hospedagem' : 'Multi-dia';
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
  return `Horário consultado em ${format(date, 'P', { locale: getDateFnsLocale(locale) })}, pode ter mudado.`;
}

export function formatPlacePriceLevel(
  priceLevel: string | null,
  priceRange: PlacePriceRangeDto | null,
): string | null {
  const levelLabel = priceLevel ? (PRICE_LEVEL_LABELS[priceLevel] ?? null) : null;

  if (priceRange?.startPrice || priceRange?.endPrice) {
    const start = priceRange.startPrice
      ? `${priceRange.startPrice.currencyCode} ${priceRange.startPrice.amount}`
      : null;
    const end = priceRange.endPrice
      ? `${priceRange.endPrice.currencyCode} ${priceRange.endPrice.amount}`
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
