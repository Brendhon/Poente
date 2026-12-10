import type { TFunction } from 'i18next';
import { readApiError } from '@/shared/api/error-reader';

export function isTripNotFoundError(error: unknown): boolean {
  const parsed = readApiError(error);
  return parsed.kind === 'api' && (parsed.status === 404 || parsed.code === 'TRIP_NOT_FOUND');
}

export function isTripMissingOrInvalidIdError(error: unknown): boolean {
  const parsed = readApiError(error);
  if (parsed.kind !== 'api') {
    return false;
  }
  return (
    parsed.status === 404 ||
    parsed.code === 'TRIP_NOT_FOUND' ||
    (parsed.status === 400 && parsed.code === 'INVALID_REQUEST')
  );
}

export function isActivityMissingOrInvalidIdError(error: unknown): boolean {
  const parsed = readApiError(error);
  if (parsed.kind !== 'api') {
    return false;
  }
  return (
    parsed.status === 404 ||
    parsed.code === 'TRIP_NOT_FOUND' ||
    parsed.code === 'ACTIVITY_NOT_FOUND' ||
    (parsed.status === 400 && parsed.code === 'INVALID_REQUEST')
  );
}

/** A place lookup failure that a later retry can fix: no connection, throttling, or a server error. */
export function isTransientError(error: unknown): boolean {
  const parsed = readApiError(error);
  return (
    parsed.kind === 'network' ||
    (parsed.kind === 'api' &&
      parsed.status !== undefined &&
      (parsed.status === 429 || parsed.status >= 500))
  );
}

export function isTripDatesConflictError(error: unknown): boolean {
  const parsed = readApiError(error);
  return parsed.kind === 'api' && parsed.code === 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES';
}

export function getTripsLoadErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return t('errors.network');
  }

  return t('errors.tripsLoad');
}

export function getTripSaveErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return t('errors.networkSave');
  }

  if (parsed.kind === 'api') {
    if (parsed.code === 'TRIP_CURRENCY_LOCKED') {
      return t('errors.currencyLocked');
    }
    if (parsed.code === 'TRIP_DATES_CONFLICT_WITH_ACTIVITIES') {
      const rawCount = parsed.details?.affectedActivitiesCount;
      const count =
        typeof rawCount === 'number' && Number.isInteger(rawCount) && rawCount > 0
          ? rawCount
          : null;

      return count === null
        ? t('errors.datesConflictUnknown')
        : t('errors.datesConflict', { count });
    }

    if (parsed.status === 404 || parsed.code === 'TRIP_NOT_FOUND') {
      return t('errors.tripNotFound');
    }
    if (parsed.code === 'VALIDATION_ERROR' || parsed.code === 'INVALID_REQUEST') {
      return t('errors.tripInvalid');
    }
  }

  return t('errors.tripSave');
}

export function getTripDeleteErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return t('errors.networkDelete');
  }

  if (parsed.kind === 'api' && (parsed.status === 404 || parsed.code === 'TRIP_NOT_FOUND')) {
    return t('errors.tripNotFound');
  }

  return t('errors.tripDelete');
}

export function getItineraryLoadErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return t('errors.network');
  }

  return t('errors.itineraryLoad');
}

export function getActivityLoadErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return t('errors.network');
  }

  if (
    parsed.kind === 'api' &&
    (parsed.status === 404 ||
      parsed.code === 'ACTIVITY_NOT_FOUND' ||
      parsed.code === 'TRIP_NOT_FOUND')
  ) {
    return t('errors.activityNotFound');
  }

  return t('errors.activityLoad');
}

export function getActivitySaveErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return t('errors.networkSave');
  }

  if (parsed.kind === 'api') {
    if (parsed.code === 'TRIP_NOT_FOUND') {
      return t('errors.tripNotFound');
    }
    if (parsed.code === 'ACTIVITY_COST_CURRENCY_MISMATCH') {
      return t('errors.activityCurrencyChanged');
    }
    if (parsed.code === 'ACTIVITY_NOT_FOUND' || parsed.status === 404) {
      return t('errors.activityNotFound');
    }
    if (parsed.code === 'VALIDATION_ERROR' || parsed.code === 'INVALID_REQUEST') {
      return t('errors.activityInvalid');
    }
  }

  return t('errors.activitySave');
}

export function getActivityDeleteErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return t('errors.networkDelete');
  }

  if (
    parsed.kind === 'api' &&
    (parsed.status === 404 ||
      parsed.code === 'ACTIVITY_NOT_FOUND' ||
      parsed.code === 'TRIP_NOT_FOUND')
  ) {
    return t('errors.activityNotFound');
  }

  return t('errors.activityDelete');
}

export function getPlacesErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return t('errors.placesNetwork');
  }

  if (parsed.kind === 'api') {
    if (parsed.code === 'PLACES_TIMEOUT' || parsed.status === 504) {
      return t('errors.placesTimeout');
    }
    if (parsed.code === 'PLACES_UNAVAILABLE' || parsed.status === 503) {
      return t('errors.placesUnavailable');
    }
    if (parsed.code === 'PLACE_NOT_FOUND' || parsed.status === 404) {
      return t('errors.placeNotFound');
    }
  }

  return t('errors.placesSearch');
}

export function getTripExpenseSaveErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return t('errors.networkSave');
  }

  if (parsed.kind === 'api') {
    if (parsed.code === 'TRIP_NOT_FOUND') {
      return t('errors.tripNotFound');
    }
    if (parsed.code === 'EXPENSE_NOT_FOUND' || parsed.status === 404) {
      return t('errors.expenseNotFound');
    }
    if (parsed.code === 'ACTIVITY_COST_CURRENCY_MISMATCH') {
      return t('errors.expenseCurrencyChanged');
    }
    if (parsed.code === 'VALIDATION_ERROR' || parsed.code === 'INVALID_REQUEST') {
      return t('errors.expenseInvalid');
    }
  }

  return t('errors.expenseSave');
}

export function getTripExpenseDeleteErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);

  if (parsed.kind === 'network') {
    return t('errors.networkDelete');
  }

  if (
    parsed.kind === 'api' &&
    (parsed.status === 404 ||
      parsed.code === 'EXPENSE_NOT_FOUND' ||
      parsed.code === 'TRIP_NOT_FOUND')
  ) {
    return t('errors.expenseNotFound');
  }

  return t('errors.expenseDelete');
}

export function getTravelerSaveErrorMessage(error: unknown, t: TFunction<'trips'>): string {
  const parsed = readApiError(error);
  if (parsed.kind === 'api' && parsed.code === 'TRAVELER_NOT_FOUND') {
    return t('errors.travelerRemoved');
  }
  return t('errors.travelerSave');
}
