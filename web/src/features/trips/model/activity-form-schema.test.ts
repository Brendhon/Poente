import { i18next } from '@/shared/i18n';
import { describe, expect, it } from 'vitest';
import {
  createActivityFormSchema,
  toActivityFormValues,
  toActivityMutationPayload,
} from './activity-form-schema';

const t = i18next.getFixedT('pt-BR', 'trips');

const TRIP_BOUNDS = {
  startDate: '2027-03-10',
  endDate: '2027-03-15',
};

describe('activity-form-schema', () => {
  const schema = createActivityFormSchema(t, TRIP_BOUNDS);

  it('normalizes localized costs and distinguishes a clear from an omitted change', () => {
    const draft = {
      ...toActivityFormValues({
        tripStartDate: TRIP_BOUNDS.startDate,
        tripEndDate: TRIP_BOUNDS.endDate,
      }),
      title: 'Buggy',
      costAmount: '185,50',
    };
    expect(schema.safeParse(draft).success).toBe(true);
    expect(toActivityMutationPayload(draft, true, 'BRL').cost).toEqual({
      amount: '185.50',
      currency: 'BRL',
    });
    expect(toActivityMutationPayload(draft).cost).toBeUndefined();
    expect(toActivityMutationPayload({ ...draft, costAmount: '' }, true, 'BRL').cost).toEqual({
      amount: null,
      currency: 'BRL',
    });
    const jpy = createActivityFormSchema(t, TRIP_BOUNDS, 'JPY', 0);
    expect(jpy.safeParse(draft).success).toBe(false);
    expect(jpy.safeParse({ ...draft, costAmount: '0' }).success).toBe(true);
    expect(
      createActivityFormSchema(t, TRIP_BOUNDS, 'IQD', 3).safeParse({
        ...draft,
        costAmount: '1,235',
      }).success,
    ).toBe(true);
  });

  it('rejects dates outside trip bounds and endDate before startDate', () => {
    const outOfBounds = schema.safeParse({
      status: 'idea',
      type: 'leisure',
      subType: 'museum',
      title: 'Museu do Prado',
      place: null,
      startDate: '2027-03-09',
      endDate: '2027-03-16',
      startTime: '',
      endTime: '',
      notes: '',
      costAmount: '',
    });

    expect(outOfBounds.success).toBe(false);
    if (!outOfBounds.success) {
      const messages = outOfBounds.error.issues.map((issue) => issue.message);
      expect(messages.some((msg) => msg.includes('período da viagem'))).toBe(true);
    }

    const reversedDates = schema.safeParse({
      status: 'idea',
      type: 'leisure',
      subType: '',
      title: 'Passeio',
      place: null,
      startDate: '2027-03-12',
      endDate: '2027-03-11',
      startTime: '',
      endTime: '',
      notes: '',
      costAmount: '',
    });
    expect(reversedDates.success).toBe(false);
  });

  it('enforces startTime before endTime on the same day while allowing overnight stays', () => {
    const endWithoutStart = schema.safeParse({
      status: 'idea',
      type: 'food',
      subType: 'restaurant',
      title: 'Jantar',
      place: null,
      startDate: '2027-03-11',
      endDate: '2027-03-11',
      startTime: '',
      endTime: '21:00',
      notes: '',
      costAmount: '',
    });
    expect(endWithoutStart.success).toBe(false);

    const invalidSameDay = schema.safeParse({
      status: 'idea',
      type: 'food',
      subType: 'restaurant',
      title: 'Almoço',
      place: null,
      startDate: '2027-03-11',
      endDate: '2027-03-11',
      startTime: '14:00',
      endTime: '13:00',
      notes: '',
      costAmount: '',
    });
    expect(invalidSameDay.success).toBe(false);

    const multiDayStay = schema.safeParse({
      status: 'idea',
      type: 'accommodation',
      subType: 'hotel',
      title: 'Hotel Lisboa',
      place: null,
      startDate: '2027-03-10',
      endDate: '2027-03-13',
      startTime: '15:00',
      endTime: '11:00',
      notes: 'Check-in às 15h',
      costAmount: '',
    });
    expect(multiDayStay.success).toBe(true);
  });

  it('uses valid prefillDate within trip bounds and serializes empty strings to null', () => {
    const prefilled = toActivityFormValues({
      tripStartDate: '2027-03-10',
      tripEndDate: '2027-03-15',
      prefillDate: '2027-03-12',
    });
    expect(prefilled.startDate).toBe('2027-03-12');
    expect(prefilled.endDate).toBe('2027-03-12');

    const invalidPrefill = toActivityFormValues({
      tripStartDate: '2027-03-10',
      tripEndDate: '2027-03-15',
      prefillDate: '2027-04-01',
    });
    expect(invalidPrefill.startDate).toBe('2027-03-10');

    expect(
      toActivityMutationPayload({
        ...prefilled,
        title: '  Passeio livre  ',
        subType: '',
        startTime: '',
        endTime: '',
        notes: '   ',
      }),
    ).toEqual({
      status: 'idea',
      type: 'leisure',
      subType: null,
      title: 'Passeio livre',
      place: null,
      startDate: '2027-03-12',
      endDate: '2027-03-12',
      startTime: null,
      endTime: null,
      notes: null,
    });
  });
});
