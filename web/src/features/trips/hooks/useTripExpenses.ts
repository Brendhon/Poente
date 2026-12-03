import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  createTripExpense,
  deleteTripExpense,
  updateTripExpense,
  type TripExpensePayload,
} from '../api/trip-expenses-api';
import { tripKeys } from './trip-query-keys';

export function useCreateTripExpenseMutation(tripId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: TripExpensePayload) => createTripExpense(tripId, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: tripKeys.itinerary(tripId) }),
        queryClient.invalidateQueries({ queryKey: tripKeys.details() }),
      ]);
    },
  });
}

export function useUpdateTripExpenseMutation(tripId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ expenseId, payload }: { expenseId: string; payload: TripExpensePayload }) =>
      updateTripExpense(tripId, expenseId, payload),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: tripKeys.itinerary(tripId) }),
        queryClient.invalidateQueries({ queryKey: tripKeys.details() }),
      ]);
    },
  });
}

export function useDeleteTripExpenseMutation(tripId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (expenseId: string) => deleteTripExpense(tripId, expenseId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: tripKeys.itinerary(tripId) }),
        queryClient.invalidateQueries({ queryKey: tripKeys.details() }),
      ]);
    },
  });
}
