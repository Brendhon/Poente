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
): WebSharePayload {
  if (!itinerary) {
    return {
      title: 'Roteiro compartilhado · Poente',
      text: 'Veja o roteiro da viagem no Poente:',
      url,
    };
  }

  const range = formatTripDateRange(itinerary.startDate, itinerary.endDate);
  return {
    title: `${itinerary.title} · Poente`,
    text: `Confira o roteiro "${itinerary.title}" (${range}) no Poente:`,
    url,
  };
}

/** Formats an itinerary invitation message with its link for chat or email paste. */
export function formatItineraryShareMessage(
  url: string,
  itinerary?: ShareableItinerarySummary,
): string {
  const { text, url: shareUrl } = buildItineraryShareData(url, itinerary);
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
export function buildCalendarShareData(feedUrl: string, tripName?: string): WebSharePayload {
  const trimmedName = tripName?.trim();
  return {
    title: trimmedName ? `Agenda · ${trimmedName} · Poente` : 'Agenda da viagem · Poente',
    text: trimmedName
      ? `Assine a agenda da viagem "${trimmedName}" no Poente:`
      : 'Assine a agenda da viagem no Poente:',
    url: feedUrl,
  };
}
