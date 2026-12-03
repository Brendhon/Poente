import { apiClient } from '@/shared/api/http-client';
import type { ActivityType } from './activities-api';

export interface TripExpenseDto {
  id: string;
  tripId: string;
  title: string;
  category: ActivityType;
  costAmount: string;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TripExpensePayload {
  title: string;
  category: ActivityType;
  cost: { amount: string; currency: string };
  notes: string | null;
}

function expensesPath(tripId: string) {
  return `/trips/${encodeURIComponent(tripId)}/expenses`;
}

export async function listTripExpenses(
  tripId: string,
  signal?: AbortSignal,
): Promise<TripExpenseDto[]> {
  const { data } = await apiClient.get<TripExpenseDto[]>(expensesPath(tripId), { signal });
  return data;
}

export async function createTripExpense(
  tripId: string,
  payload: TripExpensePayload,
): Promise<TripExpenseDto> {
  const { data } = await apiClient.post<TripExpenseDto>(expensesPath(tripId), payload);
  return data;
}

export async function updateTripExpense(
  tripId: string,
  expenseId: string,
  payload: TripExpensePayload,
): Promise<TripExpenseDto> {
  const { data } = await apiClient.put<TripExpenseDto>(
    `${expensesPath(tripId)}/${encodeURIComponent(expenseId)}`,
    payload,
  );
  return data;
}

export async function deleteTripExpense(tripId: string, expenseId: string): Promise<void> {
  await apiClient.delete(`${expensesPath(tripId)}/${encodeURIComponent(expenseId)}`);
}
