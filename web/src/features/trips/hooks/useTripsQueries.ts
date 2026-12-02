import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createTrip,
  deleteTrip,
  getTrip,
  listTrips,
  listTripTravelers,
  saveTripTraveler,
  removeTripTraveler,
  type TravelerPayload,
  updateTrip,
  type TripFilter,
  type TripMutationPayload,
} from '../api/trips-api';
import { formatLocalIsoDate } from '../model/trip-dates';
import { isTripMissingOrInvalidIdError } from '../model/trip-errors';
import { tripKeys } from './trip-query-keys';

export const TRIPS_PAGE_SIZE = 20;

export function useTripsListQuery(filter: TripFilter, page: number) {
  const today = formatLocalIsoDate();

  return useQuery({
    queryKey: tripKeys.list(filter, page, today),
    queryFn: ({ signal }) => listTrips({ filter, page, size: TRIPS_PAGE_SIZE, today }, signal),
    placeholderData: keepPreviousData,
  });
}

export function useTripQuery(tripId: string | undefined, enabled = true) {
  const today = formatLocalIsoDate();

  return useQuery({
    queryKey: tripKeys.detail(tripId ?? '', today),
    queryFn: ({ signal }) => getTrip(tripId!, today, signal),
    enabled: Boolean(tripId) && enabled,
    retry: (failureCount, error) => {
      if (isTripMissingOrInvalidIdError(error)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

export function useCreateTripMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: Parameters<typeof createTrip>[0]) => createTrip(payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: tripKeys.lists() });
    },
  });
}

export function useUpdateTripMutation(tripId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: TripMutationPayload) => updateTrip(tripId, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: tripKeys.all });
    },
  });
}

export function useDeleteTripMutation(tripId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => deleteTrip(tripId),
    onSuccess: async () => {
      const detailKeyPrefix = [...tripKeys.details(), tripId];
      await queryClient.cancelQueries({ queryKey: detailKeyPrefix });
      queryClient.removeQueries({ queryKey: detailKeyPrefix });
      await queryClient.invalidateQueries({ queryKey: tripKeys.lists() });
    },
  });
}

export function useTripTravelersQuery(tripId: string, enabled: boolean) {
  return useQuery({
    queryKey: tripKeys.travelers(tripId),
    queryFn: ({ signal }) => listTripTravelers(tripId, signal),
    enabled,
  });
}

export function useTripTravelerMutation(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (
      change:
        { payload: TravelerPayload; id?: string; alreadyCounted?: boolean } | { remove: string },
    ) => {
      if ('remove' in change) await removeTripTraveler(tripId, change.remove);
      else await saveTripTraveler(tripId, change.payload, change.id, change.alreadyCounted);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: tripKeys.all });
    },
  });
}
