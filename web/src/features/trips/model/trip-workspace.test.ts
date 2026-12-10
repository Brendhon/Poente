import { i18next } from '@/shared/i18n';
import { describe, expect, it } from 'vitest';
import type {
  ActivityDto,
  ItineraryDayDto,
  ScheduledActivityDto,
  TripItineraryDto,
} from '../api/activities-api';
import type { TravelerDto } from '../api/trips-api';
import {
  itineraryHasCosts,
  resolveItineraryView,
  rosterSummary,
  selectedActivityContext,
} from './trip-workspace';

const t = i18next.getFixedT('pt-BR', 'trips');

const activity = (id: string, title = id, costAmount: string | null = null) =>
  ({ id, title, costAmount }) as ActivityDto;

const scheduled = (item: ActivityDto, conflictingActivityIds: string[] = []) =>
  ({
    activity: item,
    durationMinutes: 60,
    hasTimeConflict: conflictingActivityIds.length > 0,
    conflictingActivityIds,
  }) as ScheduledActivityDto;

const day = (dayNumber: number, groups: Partial<ItineraryDayDto>) =>
  ({ dayNumber, banners: [], untimedItems: [], timedItems: [], ...groups }) as ItineraryDayDto;

const itinerary = (days: ItineraryDayDto[], expenses: TripItineraryDto['expenses'] = []) =>
  ({ days, expenses }) as TripItineraryDto;

describe('rosterSummary', () => {
  it('adds unnamed travelers to named ones and names at most three', () => {
    const items = ['Ana', 'Bia', 'Caio', 'Duda'].map((name) => ({ name }) as TravelerDto);
    expect(rosterSummary({ items, manualTravelerCount: 2 })).toEqual({
      travelerCount: 6,
      travelerNames: 'Ana, Bia, Caio',
    });
  });

  it('counts nobody before the roster loads', () => {
    expect(rosterSummary(undefined)).toEqual({ travelerCount: 0, travelerNames: undefined });
  });
});

describe('itineraryHasCosts', () => {
  it('finds a cost on any kind of activity or a general expense', () => {
    expect(itineraryHasCosts(undefined)).toBe(false);
    expect(itineraryHasCosts(itinerary([day(1, { untimedItems: [activity('a')] })]))).toBe(false);
    expect(
      itineraryHasCosts(
        itinerary([day(1, { timedItems: [scheduled(activity('a', 'A', '10.00'))] })]),
      ),
    ).toBe(true);
    expect(
      itineraryHasCosts(
        itinerary([day(1, {})], [{ id: 'e' }] as NonNullable<TripItineraryDto['expenses']>),
      ),
    ).toBe(true);
  });
});

describe('selectedActivityContext', () => {
  it('prefers the timed entry and joins one warning per conflicting day', () => {
    const show = activity('show', 'Show');
    const dinner = activity('dinner', 'Jantar');
    const result = selectedActivityContext(
      itinerary([
        day(1, { banners: [activity('show', 'Banner')] }),
        day(2, { timedItems: [scheduled(show, ['dinner']), scheduled(dinner)] }),
        day(3, { timedItems: [scheduled(show, ['gone'])] }),
      ]),
      'show',
      t,
    );
    expect(result.activity).toBe(show);
    expect(result.conflictWarning).toBe(
      'Dia 2: conflito de horário com Jantar. Dia 3: conflito de horário detectado.',
    );
  });

  it('finds nothing without a selection', () => {
    expect(selectedActivityContext(itinerary([]), null, t)).toEqual({
      activity: undefined,
      conflictWarning: null,
    });
  });
});

describe('resolveItineraryView', () => {
  it('takes the URL, then the saved choice, then the screen and trip state', () => {
    const wide = { hasToday: false, isDesktop: true };
    expect(resolveItineraryView('agenda', 'overview', wide)).toBe('agenda');
    expect(resolveItineraryView('bogus', 'agenda', wide)).toBe('agenda');
    expect(resolveItineraryView(null, null, wide)).toBe('overview');
    expect(resolveItineraryView(null, null, { hasToday: true, isDesktop: true })).toBe('agenda');
    expect(resolveItineraryView(null, null, { hasToday: false, isDesktop: false })).toBe('agenda');
  });
});
