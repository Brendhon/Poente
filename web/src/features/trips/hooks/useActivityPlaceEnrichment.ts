import { useEffect, useRef } from 'react';
import type { ActivityDto } from '../api/activities-api';
import { useEnrichActivityPlaceMutation } from './useActivitiesQueries';

/**
 * Looks up a Google place once per opened activity that has none but can be enriched.
 * A failed lookup stays silent and is not retried for the same activity.
 */
export function useActivityPlaceEnrichment(
  tripId: string,
  activityId: string | null,
  activity: ActivityDto | undefined,
  isOpen: boolean,
) {
  const { mutate: enrichPlace, isPending: isEnrichingPlace } = useEnrichActivityPlaceMutation(
    tripId,
    activityId ?? '',
  );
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
    enrichPlace();
  }, [activity, enrichPlace, isEnrichingPlace, isOpen]);

  return { isEnrichingPlace };
}
