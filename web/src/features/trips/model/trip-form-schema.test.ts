import { describe, expect, it } from 'vitest';
import {
  mergeDestinations,
  parseDestinationInput,
  toTripFormValues,
  toTripMutationPayload,
  tripFormSchema,
} from './trip-form-schema';

describe('trip-form-schema', () => {
  const validValues = {
    name: 'Férias em Portugal',
    countryCode: 'PT',
    startDate: '2027-03-10',
    endDate: '2027-03-20',
    destinations: ['Lisboa', 'Porto'],
    description: '',
  };

  it('accepts valid trip data with empty optional description and destinations', () => {
    const result = tripFormSchema.safeParse({
      ...validValues,
      destinations: [],
      description: '   ',
    });
    expect(result.success).toBe(true);
  });

  it('requires name between 3 and 100 trimmed characters and valid country/dates', () => {
    const invalid = tripFormSchema.safeParse({
      name: '  ab ',
      countryCode: '',
      startDate: '',
      endDate: '',
      destinations: [],
      description: '',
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

  it('parses, deduplicates, and enforces max 20 destinations', () => {
    expect(parseDestinationInput(' Lisboa, , Porto , ')).toEqual(['Lisboa', 'Porto']);
    expect(mergeDestinations(['Lisboa'], ['lisboa', 'Porto'])).toEqual(['Lisboa', 'Porto']);

    const tooMany = Array.from({ length: 21 }, (_, idx) => `Cidade ${idx + 1}`);
    const result = tripFormSchema.safeParse({
      ...validValues,
      destinations: tooMany,
    });
    expect(result.success).toBe(false);
  });

  it('maps form values to TripMutationPayload and back', () => {
    const payload = toTripMutationPayload({
      ...validValues,
      name: '  Férias em Portugal  ',
      description: '   ',
    });
    expect(payload).toEqual({
      name: 'Férias em Portugal',
      description: null,
      country: { code: 'PT', name: 'Portugal' },
      destinations: ['Lisboa', 'Porto'],
      startDate: '2027-03-10',
      endDate: '2027-03-20',
    });

    const formValues = toTripFormValues({
      id: 'trip-1',
      ...payload,
      status: 'future',
      createdAt: '2026-11-26T00:00:00Z',
      updatedAt: '2026-11-26T00:00:00Z',
    });
    expect(formValues.description).toBe('');
    expect(formValues.countryCode).toBe('PT');
  });
});
