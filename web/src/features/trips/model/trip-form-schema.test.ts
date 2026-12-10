import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, DEFAULT_LOCALE, i18next } from '@/shared/i18n';
import type { DraftTraveler, TripDto } from '../api/trips-api';
import {
  isTravelerReviewRecoverable,
  mergeDestinations,
  parseDestinationInput,
  toManualTravelerCountValue,
  toTripFormPayload,
  toTripFormValues,
  toTripMutationPayload,
  createTripFormSchema,
} from './trip-form-schema';

const tripFormSchema = createTripFormSchema(i18next.getFixedT('pt-BR', 'trips'));

afterEach(() => {
  applyLocale(DEFAULT_LOCALE);
});

describe('trip-form-schema', () => {
  const validValues = {
    name: 'Férias em Portugal',
    countryCode: 'PT',
    defaultCurrency: 'BRL',
    startDate: '2027-03-10',
    endDate: '2027-03-20',
    destinations: ['Lisboa', 'Porto'],
    description: '',
    travelerCount: '',
    groupComposition: '' as const,
    budgetTier: '' as const,
    pace: '' as const,
    tripInterests: [] as string[],
    groupConstraints: '',
  };

  it('validates in the active language at parse time and preserves the saved country name', () => {
    const schema = createTripFormSchema(i18next.getFixedT(null, 'trips'));
    const invalid = { ...validValues, name: '' };
    expect(schema.safeParse(invalid).error?.issues[0].message).toBe(
      'O nome deve ter pelo menos 3 caracteres.',
    );

    applyLocale('en');
    expect(schema.safeParse(invalid).error?.issues[0].message).toBe(
      'Use at least 3 characters for the name.',
    );
    expect(
      toTripMutationPayload({ ...validValues, countryCode: 'BR' }, { code: 'BR', name: 'Brasil' })
        .country.name,
    ).toBe('Brasil');
  });

  it('accepts valid trip data with empty optional description, destinations, and profile', () => {
    const result = tripFormSchema.safeParse({
      ...validValues,
      destinations: [],
      description: '   ',
    });
    expect(result.success).toBe(true);
  });

  it('requires name between 3 and 100 trimmed characters and valid country/dates', () => {
    const invalid = tripFormSchema.safeParse({
      ...validValues,
      name: '  ab ',
      countryCode: '',
      startDate: '',
      endDate: '',
      destinations: [],
    });
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      const paths = invalid.error.issues.map((issue) => issue.path[0]);
      expect(paths).toContain('name');
      expect(paths).toContain('countryCode');
      expect(paths).toContain('startDate');
      expect(paths).toContain('endDate');
    }
  });

  it('rejects endDate earlier than startDate on endDate field', () => {
    const result = tripFormSchema.safeParse({
      ...validValues,
      startDate: '2027-03-20',
      endDate: '2027-03-10',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['endDate']);
    }
  });

  it('rejects non-empty description shorter than 10 trimmed characters', () => {
    const result = tripFormSchema.safeParse({
      ...validValues,
      description: '  curta  ',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]?.path).toEqual(['description']);
    }
  });

  it('parses, deduplicates, and enforces max 20 destinations in pt-BR and en', () => {
    expect(parseDestinationInput(' Lisboa, , Porto , ')).toEqual(['Lisboa', 'Porto']);
    expect(mergeDestinations(['Lisboa'], ['lisboa', 'Porto'])).toEqual(['Lisboa', 'Porto']);

    applyLocale('en');
    expect(mergeDestinations(['Évora'], ['évora', 'Lisbon'])).toEqual(['Évora', 'Lisbon']);

    const tooMany = Array.from({ length: 21 }, (_, idx) => `Cidade ${idx + 1}`);
    const result = tripFormSchema.safeParse({
      ...validValues,
      destinations: tooMany,
    });
    expect(result.success).toBe(false);
  });

  it('validates travelerCount integer bounds (1..99) and groupConstraints max length (500)', () => {
    expect(tripFormSchema.safeParse({ ...validValues, travelerCount: '1' }).success).toBe(true);
    expect(tripFormSchema.safeParse({ ...validValues, travelerCount: '99' }).success).toBe(true);

    for (const invalidCount of ['0', '100', '-1', '1.5', 'dois']) {
      const res = tripFormSchema.safeParse({ ...validValues, travelerCount: invalidCount });
      expect(res.success).toBe(false);
      if (!res.success) {
        expect(res.error.issues[0]?.path).toEqual(['travelerCount']);
      }
    }

    const tooLongConstraints = tripFormSchema.safeParse({
      ...validValues,
      groupConstraints: 'a'.repeat(501),
    });
    expect(tooLongConstraints.success).toBe(false);
    if (!tooLongConstraints.success) {
      expect(tooLongConstraints.error.issues[0]?.path).toEqual(['groupConstraints']);
    }
  });

  it('maps form values to TripMutationPayload and back with empty and populated profile', () => {
    const minimalPayload = toTripMutationPayload({
      ...validValues,
      name: '  Férias em Portugal  ',
      description: '   ',
    });
    expect(minimalPayload).toEqual({
      name: 'Férias em Portugal',
      description: null,
      country: { code: 'PT', name: 'Portugal' },
      destinations: ['Lisboa', 'Porto'],
      startDate: '2027-03-10',
      endDate: '2027-03-20',
      profile: {
        travelerCount: null,
        groupComposition: null,
        budgetTier: null,
        pace: null,
        tripInterests: [],
        groupConstraints: null,
      },
    });

    const fullPayload = toTripMutationPayload({
      ...validValues,
      travelerCount: ' 2 ',
      groupComposition: 'couple',
      budgetTier: 'comfort',
      pace: 'balanced',
      tripInterests: ['gastronomy', 'culture'],
      groupConstraints: '  Sem escadas  ',
    });
    expect(fullPayload.profile).toEqual({
      travelerCount: 2,
      groupComposition: 'couple',
      budgetTier: 'comfort',
      pace: 'balanced',
      tripInterests: ['gastronomy', 'culture'],
      groupConstraints: 'Sem escadas',
    });

    const formValues = toTripFormValues({
      id: 'trip-1',
      ...fullPayload,
      defaultCurrency: 'BRL',
      currencyFractionDigits: 2,
      profile: {
        ...fullPayload.profile,
        namedTravelerCount: 0,
        manualTravelerCount: fullPayload.profile.travelerCount,
      },
      status: 'future',
      createdAt: '2026-11-26T00:00:00Z',
      updatedAt: '2026-11-26T00:00:00Z',
    });
    expect(formValues.travelerCount).toBe('2');
    expect(formValues.groupComposition).toBe('couple');
    expect(formValues.budgetTier).toBe('comfort');
    expect(formValues.pace).toBe('balanced');
    expect(formValues.tripInterests).toEqual(['gastronomy', 'culture']);
    expect(formValues.groupConstraints).toBe('Sem escadas');
  });

  it('reads the unnamed-traveler count from the manual count, else the trip total', () => {
    const withProfile = (profile: Partial<TripDto['profile']>) =>
      ({ profile: { travelerCount: 5, ...profile } }) as TripDto;

    expect(toManualTravelerCountValue(withProfile({ manualTravelerCount: 2 }))).toBe('2');
    expect(toManualTravelerCountValue(withProfile({}))).toBe('5');
    expect(toManualTravelerCountValue()).toBe('');
  });

  const options = {
    values: { ...validValues, travelerCount: '2' },
    mode: 'create' as const,
    defaultCurrencyDirty: false,
    countIsDirty: true,
    roster: [],
  };
  const newTraveler = {
    name: 'Ana',
    ageGroup: 'adult',
    notes: 'Vegetariana',
    preferredPace: 'relaxed',
    mobilityAccessibility: 'limited_walking',
    travelInterests: ['culture'],
    saveForFuture: true,
  } as const satisfies Omit<DraftTraveler, 'id'>;
  const reuse = {
    reference: { travelerId: 'saved-1' },
    details: { name: 'Léo', ageGroup: 'teen', notes: null },
  } as const satisfies NonNullable<DraftTraveler['reuse']>;
  const reusedTraveler = { ...reuse.details, id: 'draft-2', personKey: 'saved-1', reuse };

  it('includes new traveler details and only the review for a reused traveler on create', () => {
    const payload = toTripFormPayload({
      ...options,
      roster: [{ ...newTraveler, id: 'draft-1' }, reusedTraveler],
    });

    expect(payload.travelers).toStrictEqual([newTraveler, { reuse }]);
    expect(payload.profile.travelerCount).toBe(2);
    expect(payload.profile).not.toHaveProperty('manualTravelerCount');
  });

  it('omits travelers when the create roster is empty', () => {
    expect(toTripFormPayload(options)).not.toHaveProperty('travelers');
  });

  it('includes the manual traveler count only on edit when the count is dirty', () => {
    const editOptions = { ...options, mode: 'edit' as const, roster: [reusedTraveler] };

    const changed = toTripFormPayload(editOptions);
    expect(changed.profile.manualTravelerCount).toBe(2);
    expect(changed).not.toHaveProperty('travelers');
    expect(
      toTripFormPayload({ ...editOptions, values: { ...options.values, travelerCount: '' } })
        .profile.manualTravelerCount,
    ).toBe(0);
    expect(toTripFormPayload({ ...editOptions, countIsDirty: false }).profile).not.toHaveProperty(
      'manualTravelerCount',
    );
  });

  it('includes the default currency only when dirty', () => {
    expect(toTripFormPayload({ ...options, defaultCurrencyDirty: true }).defaultCurrency).toBe(
      'BRL',
    );
    expect(toTripFormPayload(options)).not.toHaveProperty('defaultCurrency');
  });

  const staleError = new AxiosError('Request failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status: 409,
    statusText: 'Conflict',
    headers: new AxiosHeaders(),
    config: { headers: new AxiosHeaders() },
    data: { code: 'TRAVELER_REVIEW_STALE' },
  });

  it.each([
    ['stale review code', staleError, true],
    ['404 status', { isAxiosError: true, response: { status: 404 } }, true],
    [
      'another API error mentioning the stale review code in its message',
      { isAxiosError: true, response: { status: 409, data: { message: 'TRAVELER_REVIEW_STALE' } } },
      false,
    ],
    ['non-API error', new Error('TRAVELER_REVIEW_STALE'), false],
  ] as const)('classifies recovery with a reused traveler by %s', (_label, error, expected) => {
    const payload = toTripFormPayload({ ...options, roster: [reusedTraveler] });
    expect(isTravelerReviewRecoverable(error, payload)).toBe(expected);
  });

  it('does not recover when the payload has no reused traveler', () => {
    const payload = toTripFormPayload({ ...options, roster: [{ ...newTraveler, id: 'draft-1' }] });
    expect(isTravelerReviewRecoverable(staleError, payload)).toBe(false);
    expect(isTravelerReviewRecoverable(staleError, toTripFormPayload(options))).toBe(false);
  });
});
