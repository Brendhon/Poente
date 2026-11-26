import { describe, expect, it } from 'vitest';
import { parseTripFilter, TRIP_FILTER_OPTIONS, TRIP_STATUS_META } from './trip-filters';

describe('trip-filters', () => {
  it('exposes the four pt-BR dashboard filters', () => {
    expect(TRIP_FILTER_OPTIONS).toEqual([
      { value: 'all', label: 'Todas' },
      { value: 'active', label: 'Ativas' },
      { value: 'future', label: 'Futuras' },
      { value: 'past', label: 'Passadas' },
    ]);
  });

  it('parses valid filters and falls back to all for unknown values', () => {
    expect(parseTripFilter('active')).toBe('active');
    expect(parseTripFilter('future')).toBe('future');
    expect(parseTripFilter('past')).toBe('past');
    expect(parseTripFilter('all')).toBe('all');
    expect(parseTripFilter(null)).toBe('all');
    expect(parseTripFilter('unknown')).toBe('all');
  });

  it('maps each TripStatus to a pt-BR label and badge variant', () => {
    expect(TRIP_STATUS_META.active.label).toBe('Ativa');
    expect(TRIP_STATUS_META.future.label).toBe('Futura');
    expect(TRIP_STATUS_META.past.label).toBe('Passada');
  });
});
