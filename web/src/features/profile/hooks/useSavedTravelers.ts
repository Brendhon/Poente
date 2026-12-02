import { useQuery } from '@tanstack/react-query';
import { listSavedTravelers } from '../api/saved-travelers-api';

export const savedTravelerKeys = {
  all: ['savedTravelers'] as const,
  page: (page: number) => ['savedTravelers', 'page', page] as const,
  item: (id: string) => ['savedTravelers', 'item', id] as const,
};

export function useSavedTravelers(page: number) {
  return useQuery({
    queryKey: savedTravelerKeys.page(page),
    queryFn: ({ signal }) => listSavedTravelers(page, signal),
  });
}
