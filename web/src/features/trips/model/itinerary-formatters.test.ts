import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import type { ScheduledActivityDto } from '../api/activities-api';
import {
  formatActivityTimeRange,
  formatDurationMinutes,
  formatItineraryDayHeading,
  formatHistoricalHoursNote,
  formatPlacePriceLevel,
  getBannerDayRoleLabel,
  resolveConflictingTitles,
  toSafeExternalHref,
} from './itinerary-formatters';

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

describe('itinerary-formatters', () => {
  it('formats durations and time ranges in pt-BR', () => {
    expect(formatDurationMinutes(0)).toBe('0min');
    expect(formatDurationMinutes(45)).toBe('45min');
    expect(formatDurationMinutes(120)).toBe('2h');
    expect(formatDurationMinutes(150)).toBe('2h 30min');

    expect(formatActivityTimeRange(null, null)).toBe('Sem horário fixo');
    expect(formatActivityTimeRange('19:30', null)).toBe('A partir das 19:30');
    expect(formatActivityTimeRange('10:00', '12:30')).toBe('10:00 – 12:30');
  });

  it('formats day headings in pt-BR and en and multi-day banner role labels', () => {
    const ptHeading = formatItineraryDayHeading('2027-03-10', 'pt-BR');
    expect(ptHeading.shortLabel).toBe('10 mar');
    expect(ptHeading.fullLabel).toBe('quarta-feira, 10 de março');

    const enHeading = formatItineraryDayHeading('2027-03-10', 'en');
    expect(enHeading.shortLabel).toBe('Mar 10');
    expect(enHeading.fullLabel).toBe('Wednesday, March 10');

    applyLocale('en');
    expect(formatItineraryDayHeading('2027-03-10').shortLabel).toBe('Mar 10');

    const stay = { type: 'accommodation' as const, startDate: '2027-03-10', endDate: '2027-03-13' };
    expect(getBannerDayRoleLabel(stay, '2027-03-10')).toBe('Check-in');
    expect(getBannerDayRoleLabel(stay, '2027-03-11')).toBe('Stay');
    expect(getBannerDayRoleLabel(stay, '2027-03-11', 'pt-BR')).toBe('Estadia');
    expect(formatActivityTimeRange('19:30', '21:00', 'en')).toBe('7:30 PM – 9:00 PM');
    expect(getBannerDayRoleLabel(stay, '2027-03-13')).toBe('Check-out');
  });

  it('resolves conflicting activity titles, place price levels, and safe external URLs', () => {
    const items: ScheduledActivityDto[] = [
      {
        activity: {
          id: 'a1',
          tripId: 't1',
          type: 'leisure',
          subType: 'museum',
          title: 'Museu do Prado',
          place: null,
          startDate: '2027-03-10',
          endDate: '2027-03-10',
          startTime: '10:00',
          endTime: '12:30',
          notes: null,
          status: 'idea',
          costAmount: null,
          createdAt: '2026-11-26T00:00:00Z',
          updatedAt: '2026-11-26T00:00:00Z',
        },
        durationMinutes: 150,
        hasTimeConflict: true,
        conflictingActivityIds: ['a2'],
      },
      {
        activity: {
          id: 'a2',
          tripId: 't1',
          type: 'food',
          subType: 'cafe',
          title: 'Café da Manhã',
          place: null,
          startDate: '2027-03-10',
          endDate: '2027-03-10',
          startTime: '11:30',
          endTime: '12:15',
          notes: null,
          status: 'idea',
          costAmount: null,
          createdAt: '2026-11-26T00:00:00Z',
          updatedAt: '2026-11-26T00:00:00Z',
        },
        durationMinutes: 45,
        hasTimeConflict: true,
        conflictingActivityIds: ['a1'],
      },
    ];

    expect(resolveConflictingTitles(['a2'], items)).toEqual(['Café da Manhã']);
    expect(
      formatPlacePriceLevel('PRICE_LEVEL_MODERATE', {
        startPrice: { currencyCode: 'EUR', amount: 15 },
        endPrice: { currencyCode: 'EUR', amount: 30 },
      }),
    ).toBe('Moderado (EUR 15 – EUR 30)');
    expect(formatPlacePriceLevel('PRICE_LEVEL_FREE', null, 'en')).toBe('Free');

    expect(toSafeExternalHref('https://maps.google.com/?cid=123')).toBe(
      'https://maps.google.com/?cid=123',
    );
    expect(toSafeExternalHref('javascript:alert(1)')).toBeNull();
  });

  it('dates historical opening hours in pt-BR and en and stays silent for current ones', () => {
    expect(formatHistoricalHoursNote('2026-05-14', 'pt-BR')).toBe(
      'Horário consultado em 14/05/2026, pode ter mudado.',
    );
    expect(formatHistoricalHoursNote('2026-05-14', 'en')).toBe(
      'Hours were checked on 05/14/2026 and may have changed.',
    );
    expect(formatHistoricalHoursNote(null)).toBeNull();
    expect(formatHistoricalHoursNote(undefined)).toBeNull();
    expect(formatHistoricalHoursNote('not-a-date')).toBeNull();
  });
});
