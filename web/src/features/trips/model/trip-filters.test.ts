import { describe, expect, it } from 'vitest';
import { parseTripFilter, TRIP_FILTER_OPTIONS, TRIP_STATUS_META } from './trip-filters';

describe('trip-filters', () => {
  it('exposes the four dashboard filters in display order', () => {
    expect(TRIP_FILTER_OPTIONS.map(({ value }) => value)).toEqual([
      'all',
      'active',
      'future',
      'past',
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

  it('maps each TripStatus to its badge variant', () => {
    expect(TRIP_STATUS_META.active.variant).toBe('info');
    expect(TRIP_STATUS_META.future.variant).toBe('accent');
    expect(TRIP_STATUS_META.past.variant).toBe('neutral');
  });
});
