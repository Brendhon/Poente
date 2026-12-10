import { useQuery } from '@tanstack/react-query';
import { useActiveLocale } from '@/shared/i18n';
import { useAuth } from '@/shared/session';
import { getPlaceDetails, getPlacePhotos } from '../api/places-api';
import { placeKeys } from './trip-query-keys';

// Each fetch is a billed Google request, and the extras are optional: no retries, kept a while.
const PLACE_STALE_TIME_MS = 10 * 60 * 1000;

export function usePlaceDetailsQuery(placeId: string | undefined) {
  const { user } = useAuth();
  const activeLocale = useActiveLocale();
  const locale = user?.preferredLocale ?? activeLocale;
  return useQuery({
    queryKey: placeKeys.detail(placeId ?? '', locale),
    queryFn: ({ signal }) => getPlaceDetails(placeId!, undefined, signal, locale),
    enabled: Boolean(placeId),
    staleTime: PLACE_STALE_TIME_MS,
    retry: false,
  });
}

export function usePlacePhotosQuery(placeId: string | undefined) {
  return useQuery({
    queryKey: placeKeys.photos(placeId ?? ''),
    queryFn: ({ signal }) => getPlacePhotos(placeId!, signal),
    enabled: Boolean(placeId),
    staleTime: PLACE_STALE_TIME_MS,
    retry: false,
  });
}
