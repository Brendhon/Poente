import type { TripFilter } from '../api/trips-api';

export const tripKeys = {
  all: ['trips'] as const,
  lists: () => [...tripKeys.all, 'list'] as const,
  list: (filter: TripFilter, page: number, today: string) =>
    [...tripKeys.lists(), { filter, page, today }] as const,
  details: () => [...tripKeys.all, 'detail'] as const,
  detail: (tripId: string, today: string) => [...tripKeys.details(), tripId, today] as const,
};
