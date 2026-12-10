import type { assistant } from '@/shared/i18n/catalogs/pt-BR/assistant';
import { readApiError } from '@/shared/api/error-reader';

export type AtlasErrorKey = `errors.${keyof typeof assistant.errors}`;

/** Classifies Atlas failures by code and status. */
export function getAtlasErrorKey(error: unknown): AtlasErrorKey {
  const parsed = readApiError(error);
  if (parsed.kind === 'network') return 'errors.network';
  switch (parsed.code) {
    case 'ATLAS_CONFLICT':
      return 'errors.conflict';
    case 'ATLAS_PROVIDER_UNAVAILABLE':
    case 'ATLAS_GENERATION_FAILED':
      return 'errors.reply';
    case 'ATLAS_NOT_FOUND':
      return 'errors.unavailable';
    case 'ACTIVITY_MOVE_OVERLAPS_NOT_ACCEPTED':
      return 'errors.overlap';
    case 'ACTIVITY_MOVE_PREVIEW_STALE':
      return 'errors.staleItinerary';
    case 'TRAVELER_REVIEW_STALE':
      return 'errors.staleTraveler';
    case 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES':
      return 'errors.tripDates';
    case 'VALIDATION_ERROR':
    case 'INVALID_REQUEST':
      return 'errors.invalidMessage';
    default:
      return 'errors.generic';
  }
}
