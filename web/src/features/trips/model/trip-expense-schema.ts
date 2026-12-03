import { z } from 'zod';
import type { ActivityType } from '../api/activities-api';
import type { TripExpenseDto, TripExpensePayload } from '../api/trip-expenses-api';
import {
  ACTIVITY_NOTES_MAX,
  ACTIVITY_TITLE_MAX,
  ACTIVITY_TYPE_VALUES,
  createCostPattern,
  getCostFormatErrorMessage,
} from './activity-form-schema';
import { DEFAULT_TRIP_CURRENCY } from './trip-form-schema';

export interface TripExpenseFormValues {
  title: string;
  category: ActivityType;
  costAmount: string;
  notes: string;
}

export function createTripExpenseSchema(currency = DEFAULT_TRIP_CURRENCY, fractionDigits = 2) {
  const costPattern = createCostPattern(fractionDigits);

  return z.object({
    title: z
      .string()
      .trim()
      .min(1, 'Informe um título para o custo.')
      .max(ACTIVITY_TITLE_MAX, `O título deve ter no máximo ${ACTIVITY_TITLE_MAX} caracteres.`),
    category: z.enum(ACTIVITY_TYPE_VALUES),
    costAmount: z
      .string()
      .trim()
      .min(1, 'Informe o valor do custo.')
      .refine((value) => costPattern.test(value), {
        message: getCostFormatErrorMessage(currency, fractionDigits),
      }),
    notes: z.string().refine((value) => value.trim().length <= ACTIVITY_NOTES_MAX, {
      message: `As notas devem ter no máximo ${ACTIVITY_NOTES_MAX} caracteres.`,
    }),
  });
}

export function toTripExpenseFormValues(expense?: TripExpenseDto): TripExpenseFormValues {
  if (expense) {
    return {
      title: expense.title,
      category: expense.category,
      costAmount: expense.costAmount.replace('.', ','),
      notes: expense.notes ?? '',
    };
  }

  return {
    title: '',
    category: 'transportation',
    costAmount: '',
    notes: '',
  };
}

export function toTripExpensePayload(
  values: TripExpenseFormValues,
  currency = DEFAULT_TRIP_CURRENCY,
): TripExpensePayload {
  const trimmedNotes = values.notes.trim();
  return {
    title: values.title.trim(),
    category: values.category,
    cost: {
      amount: values.costAmount.trim().replace(',', '.'),
      currency,
    },
    notes: trimmedNotes.length > 0 ? trimmedNotes : null,
  };
}
