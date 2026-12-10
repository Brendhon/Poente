import type { BadgeVariant } from '@/shared/ui';
import type { TripFilter, TripStatus } from '../api/trips-api';

export interface TripFilterOption {
  value: TripFilter;
}

export const TRIP_FILTER_OPTIONS: readonly TripFilterOption[] = [
  { value: 'all' },
  { value: 'active' },
  { value: 'future' },
  { value: 'past' },
];

const VALID_FILTERS = new Set<TripFilter>(TRIP_FILTER_OPTIONS.map((option) => option.value));

export function parseTripFilter(raw: string | null): TripFilter {
  if (raw && VALID_FILTERS.has(raw as TripFilter)) {
    return raw as TripFilter;
  }
  return 'all';
}

export interface TripStatusMeta {
  variant: BadgeVariant;
}

export const TRIP_STATUS_META: Record<TripStatus, TripStatusMeta> = {
  active: { variant: 'info' },
  future: { variant: 'accent' },
  past: { variant: 'neutral' },
};
