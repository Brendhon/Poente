import { i18next } from '@/shared/i18n';
import { describe, expect, it } from 'vitest';
import {
  createTripExpenseSchema,
  toTripExpenseFormValues,
  toTripExpensePayload,
} from './trip-expense-schema';

const t = i18next.getFixedT('pt-BR', 'trips');

describe('trip-expense-schema', () => {
  it('validates title, category, cost amount and notes for decimal currencies', () => {
    const schema = createTripExpenseSchema(t, 'BRL', 2);

    expect(
      schema.safeParse({
        title: 'Combustível e pedágios',
        category: 'transportation',
        costAmount: '640,50',
        notes: 'Ida e volta',
      }).success,
    ).toBe(true);

    expect(
      schema.safeParse({
        title: '   ',
        category: 'transportation',
        costAmount: '100',
        notes: '',
      }).success,
    ).toBe(false);

    expect(
      schema.safeParse({
        title: 'Seguro',
        category: 'other',
        costAmount: '',
        notes: '',
      }).success,
    ).toBe(false);

    expect(
      schema.safeParse({
        title: 'Seguro',
        category: 'other',
        costAmount: '10.123',
        notes: '',
      }).success,
    ).toBe(false);
  });

  it('rejects decimals for zero-fraction currencies like JPY', () => {
    const schema = createTripExpenseSchema(t, 'JPY', 0);

    expect(
      schema.safeParse({
        title: 'Passe de trem',
        category: 'transportation',
        costAmount: '5000',
        notes: '',
      }).success,
    ).toBe(true);

    expect(
      schema.safeParse({
        title: 'Passe de trem',
        category: 'transportation',
        costAmount: '5000.50',
        notes: '',
      }).success,
    ).toBe(false);
  });

  it('localizes amount validation while retaining the trip currency', () => {
    const schema = createTripExpenseSchema(i18next.getFixedT('en', 'trips'), 'JPY', 0);
    const result = schema.safeParse({
      title: 'Passe de trem',
      category: 'transportation',
      costAmount: '50.50',
      notes: '',
    });
    expect(result.error?.issues[0].message).toBe('Enter a whole amount of up to 12 digits in JPY.');
  });

  it('maps between DTO, form values, and API mutation payload', () => {
    const defaults = toTripExpenseFormValues();
    expect(defaults).toEqual({
      title: '',
      category: 'transportation',
      costAmount: '',
      notes: '',
    });

    const fromDto = toTripExpenseFormValues({
      id: 'exp-1',
      tripId: 'trip-1',
      title: 'Combustível',
      category: 'transportation',
      costAmount: '320.50',
      notes: 'Onix 1.0',
      createdAt: '2027-07-01T10:00:00Z',
      updatedAt: '2027-07-01T10:00:00Z',
    });
    expect(fromDto.costAmount).toBe('320,50');

    expect(
      toTripExpensePayload(
        {
          title: '  Combustível  ',
          category: 'transportation',
          costAmount: ' 320,50 ',
          notes: '   ',
        },
        'BRL',
      ),
    ).toEqual({
      title: 'Combustível',
      category: 'transportation',
      cost: { amount: '320.50', currency: 'BRL' },
      notes: null,
    });
  });
});
