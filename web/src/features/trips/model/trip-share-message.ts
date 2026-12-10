import { getActiveLocale, i18next } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import type { SharedItinerary } from '../api/trip-sharing-api';
import { formatTripDateRange } from './trip-dates';

export type ShareableItinerarySummary = Pick<SharedItinerary, 'title' | 'startDate' | 'endDate'>;

export interface WebSharePayload {
  title: string;
  text: string;
  url: string;
}

/** Builds a Web Share payload with trip title and dates when available. */
export function buildItineraryShareData(
  url: string,
  itinerary?: ShareableItinerarySummary,
  locale: AppLocale = getActiveLocale(),
): WebSharePayload {
  const t = i18next.getFixedT(locale, 'trips');
  if (!itinerary) {
    return {
      title: t('sharing.guestTitle'),
      text: t('sharing.genericInvite'),
      url,
    };
  }

  const range = formatTripDateRange(itinerary.startDate, itinerary.endDate, locale);
  return {
    title: `${itinerary.title} · Poente`,
    text: t('sharing.invite', { title: itinerary.title, range }),
    url,
  };
}

/** Formats an itinerary invitation message with its link for chat or email paste. */
export function formatItineraryShareMessage(
  url: string,
  itinerary?: ShareableItinerarySummary,
  locale: AppLocale = getActiveLocale(),
): string {
  const { text, url: shareUrl } = buildItineraryShareData(url, itinerary, locale);
  return `${text}\n${shareUrl}`;
}

/** Converts an HTTP(S) calendar feed URL into a `webcal://` subscription URI. */
export function buildCalendarWebcalUrl(feedUrl: string): string | null {
  const trimmed = feedUrl.trim();
  if (!/^https?:\/\/\S+$/i.test(trimmed)) {
    return null;
  }
  return trimmed.replace(/^https?:\/\//i, 'webcal://');
}

/** Builds a Web Share payload for a trip calendar subscription URL. */
export function buildCalendarShareData(
  feedUrl: string,
  tripName?: string,
  locale: AppLocale = getActiveLocale(),
): WebSharePayload {
  const t = i18next.getFixedT(locale, 'trips');
  const name = tripName?.trim();
  return {
    title: name ? t('calendar.namedTitle', { name }) : t('calendar.shareTitle'),
    text: name ? t('calendar.invite', { name }) : t('calendar.genericInvite'),
    url: feedUrl,
  };
}
