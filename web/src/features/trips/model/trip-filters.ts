import { trips as source } from '@/shared/i18n/catalogs/pt-BR/trips';
import type { BadgeVariant } from '@/shared/ui';
import type { TripFilter, TripStatus } from '../api/trips-api';

export interface TripFilterOption {
  value: TripFilter;
  label: string;
}

export const TRIP_FILTER_OPTIONS: readonly TripFilterOption[] = [
  { value: 'all', label: source.tripFilter.all },
  { value: 'active', label: source.tripFilter.active },
  { value: 'future', label: source.tripFilter.future },
  { value: 'past', label: source.tripFilter.past },
];

const VALID_FILTERS = new Set<TripFilter>(TRIP_FILTER_OPTIONS.map((option) => option.value));

export function parseTripFilter(raw: string | null): TripFilter {
  if (raw && VALID_FILTERS.has(raw as TripFilter)) {
    return raw as TripFilter;
  }
  return 'all';
}

export interface TripStatusMeta {
  label: string;
  variant: BadgeVariant;
}

export const TRIP_STATUS_META: Record<TripStatus, TripStatusMeta> = {
  active: { label: source.tripStatus.active, variant: 'info' },
  future: { label: source.tripStatus.future, variant: 'accent' },
  past: { label: source.tripStatus.past, variant: 'neutral' },
};
