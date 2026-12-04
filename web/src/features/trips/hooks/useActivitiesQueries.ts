import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createActivity,
  deleteActivity,
  enrichActivityPlace,
  getActivity,
  getPreviousPlaces,
  getTripItinerary,
  moveActivities,
  previewActivityMove,
  updateActivity,
  updateActivityStatus,
  type ActivityMutationPayload,
  type ActivityStatus,
  type ActivityMoveSelection,
  type ConfirmActivityMove,
} from '../api/activities-api';
import {
  isActivityMissingOrInvalidIdError,
  isTripMissingOrInvalidIdError,
} from '../model/trip-errors';
import { tripKeys } from './trip-query-keys';

export function useTripItineraryQuery(tripId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: tripKeys.itinerary(tripId ?? ''),
    queryFn: ({ signal }) => getTripItinerary(tripId!, signal),
    enabled: Boolean(tripId) && enabled,
    retry: (failureCount, error) => {
      if (isTripMissingOrInvalidIdError(error)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

export function usePreviousPlacesQuery(tripId: string) {
  return useQuery({
    queryKey: tripKeys.previousPlaces(tripId),
    queryFn: ({ signal }) => getPreviousPlaces(tripId, signal),
    retry: (failureCount, error) => {
      if (isTripMissingOrInvalidIdError(error)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

export function useActivityQuery(
  tripId: string | undefined,
  activityId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: tripKeys.activity(tripId ?? '', activityId ?? ''),
    queryFn: ({ signal }) => getActivity(tripId!, activityId!, signal),
    enabled: Boolean(tripId) && Boolean(activityId) && enabled,
    retry: (failureCount, error) => {
      if (isActivityMissingOrInvalidIdError(error)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

export function useCreateActivityMutation(tripId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ActivityMutationPayload) => createActivity(tripId, payload),
    onSuccess: async (created) => {
      queryClient.setQueryData(tripKeys.activity(tripId, created.id), created);
      await queryClient.invalidateQueries({ queryKey: tripKeys.itinerary(tripId) });
    },
  });
}

export function useUpdateActivityMutation(tripId: string, activityId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ActivityMutationPayload) => updateActivity(tripId, activityId, payload),
    onSuccess: async (updated) => {
      queryClient.setQueryData(tripKeys.activity(tripId, activityId), updated);
      await queryClient.invalidateQueries({ queryKey: tripKeys.itinerary(tripId) });
    },
  });
}

export function useUpdateActivityStatusMutation(tripId: string, activityId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (status: ActivityStatus) => updateActivityStatus(tripId, activityId, status),
    onSuccess: async (updated) => {
      const key = tripKeys.activity(tripId, activityId);
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, updated);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: tripKeys.itinerary(tripId) }),
        queryClient.invalidateQueries({ queryKey: tripKeys.movePreviews(tripId) }),
      ]);
    },
  });
}

export function useEnrichActivityPlaceMutation(tripId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (activityId: string) => enrichActivityPlace(tripId, activityId),
    onSuccess: async (updated, activityId) => {
      const key = tripKeys.activity(tripId, activityId);
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData(key, updated);
      await queryClient.invalidateQueries({ queryKey: tripKeys.itinerary(tripId) });
    },
  });
}

export function useDeleteActivityMutation(tripId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (activityId: string) => deleteActivity(tripId, activityId),
    onSuccess: async (_data, activityId) => {
      const activityKey = tripKeys.activity(tripId, activityId);
      await queryClient.cancelQueries({ queryKey: activityKey });
      queryClient.removeQueries({ queryKey: activityKey });
      await queryClient.invalidateQueries({ queryKey: tripKeys.itinerary(tripId) });
    },
  });
}

export function useActivityMovePreview(tripId: string, selection: ActivityMoveSelection) {
  return useQuery({
    queryKey: tripKeys.movePreview(tripId, selection),
    queryFn: ({ signal }) => previewActivityMove(tripId, selection, signal),
    enabled: Boolean(selection.destinationDate && selection.activityIds.length),
    staleTime: 0,
    networkMode: 'always',
    retry: false,
  });
}

export function useMoveActivitiesMutation(tripId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    networkMode: 'always',
    mutationFn: (confirmation: ConfirmActivityMove) => moveActivities(tripId, confirmation),
    onSuccess: async (activities) => {
      for (const activity of activities) {
        const key = tripKeys.activity(tripId, activity.id);
        await queryClient.cancelQueries({ queryKey: key });
        queryClient.setQueryData(key, activity);
      }
      await queryClient.invalidateQueries({ queryKey: tripKeys.itinerary(tripId) });
    },
  });
}
