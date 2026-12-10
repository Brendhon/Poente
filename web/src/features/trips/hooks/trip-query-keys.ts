import type { AppLocale } from '@/shared/i18n';
import type { ActivityMoveSelection } from '../api/activities-api';
import type { TripFilter } from '../api/trips-api';

export const placeKeys = {
  all: ['places'] as const,
  detail: (placeId: string, locale: AppLocale) =>
    [...placeKeys.all, 'detail', placeId, locale] as const,
  photos: (placeId: string) => [...placeKeys.all, 'photos', placeId] as const,
};

export const tripKeys = {
  all: ['trips'] as const,
  lists: () => [...tripKeys.all, 'list'] as const,
  list: (filter: TripFilter, page: number, today: string) =>
    [...tripKeys.lists(), { filter, page, today }] as const,
  details: () => [...tripKeys.all, 'detail'] as const,
  detail: (tripId: string, today: string) => [...tripKeys.details(), tripId, today] as const,
  travelers: (tripId: string) => [...tripKeys.all, 'travelers', tripId] as const,
  travelerSources: (query: string, page: number) =>
    [...tripKeys.all, 'traveler-sources', query, page] as const,
  travelerSourcePreview: (id: string) => [...tripKeys.all, 'traveler-source-preview', id] as const,
  itineraries: () => [...tripKeys.all, 'itinerary'] as const,
  itinerary: (tripId: string) => [...tripKeys.itineraries(), tripId] as const,
  movePreviews: (tripId: string) => [...tripKeys.all, 'move-preview', tripId] as const,
  movePreview: (tripId: string, selection: ActivityMoveSelection) =>
    [...tripKeys.movePreviews(tripId), selection] as const,
  previousPlaces: (tripId: string) => [...tripKeys.all, 'previous-places', tripId] as const,
  activities: (tripId: string) => [...tripKeys.all, 'activity', tripId] as const,
  activity: (tripId: string, activityId: string) =>
    [...tripKeys.activities(tripId), activityId] as const,
};
