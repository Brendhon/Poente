import type { BadgeVariant } from '@/shared/ui';
import type { TripFilter, TripStatus } from '../api/trips-api';

export interface TripFilterOption {
  value: TripFilter;
  label: string;
}

export const TRIP_FILTER_OPTIONS: readonly TripFilterOption[] = [
  { value: 'all', label: 'Todas' },
  { value: 'active', label: 'Ativas' },
  { value: 'future', label: 'Futuras' },
  { value: 'past', label: 'Passadas' },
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
  active: { label: 'Ativa', variant: 'info' },
  future: { label: 'Futura', variant: 'accent' },
  past: { label: 'Passada', variant: 'neutral' },
};
