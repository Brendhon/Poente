import { useCallback, useEffect, useRef } from 'react';
import type { ActivityDto } from '../api/activities-api';
import { isTransientError } from '../model/trip-errors';
import { useEnrichActivityPlaceMutation } from './useActivitiesQueries';

/**
 * Looks up a Google place once per opened activity that has none but can be enriched. A lookup
 * fails when the request hits a transient error or when the API answers without a place while the
 * activity can still be enriched (Places was unavailable); the failure is reported, and only the
 * traveler retries it.
 */
export function useActivityPlaceEnrichment(
  tripId: string,
  activity: ActivityDto | undefined,
  isOpen: boolean,
) {
  const {
    mutate: enrichPlace,
    isPending: isEnrichingPlace,
    data,
    error,
    variables,
  } = useEnrichActivityPlaceMutation(tripId);
  const attemptedEnrichRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      !isOpen ||
      !activity ||
      activity.place !== null ||
      !activity.canEnrichPlace ||
      isEnrichingPlace ||
      attemptedEnrichRef.current === activity.id
    ) {
      return;
    }
    attemptedEnrichRef.current = activity.id;
    enrichPlace(activity.id);
  }, [activity, enrichPlace, isEnrichingPlace, isOpen]);

  const enrichFailed =
    activity !== undefined &&
    variables === activity.id &&
    !isEnrichingPlace &&
    (error ? isTransientError(error) : data?.place === null && data.canEnrichPlace === true);
  const retryEnrichment = useCallback(() => {
    if (activity) enrichPlace(activity.id);
  }, [activity, enrichPlace]);

  return { isEnrichingPlace, enrichFailed, retryEnrichment };
}
