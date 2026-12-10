import { getActiveLocale } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import type { TFunction } from 'i18next';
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

export function createTripExpenseSchema(
  t: TFunction<'trips'>,
  currency = DEFAULT_TRIP_CURRENCY,
  fractionDigits = 2,
) {
  const costPattern = createCostPattern(fractionDigits);

  return z.object({
    title: z
      .string()
      .trim()
      .min(1, { error: () => t('validation.expenseTitleRequired') })
      .max(ACTIVITY_TITLE_MAX, {
        error: () => t('validation.titleMax', { max: ACTIVITY_TITLE_MAX }),
      }),
    category: z.enum(ACTIVITY_TYPE_VALUES, { error: () => t('validation.invalidCategory') }),
    costAmount: z
      .string()
      .trim()
      .min(1, { error: () => t('validation.expenseAmountRequired') })
      .refine((value) => costPattern.test(value), {
        error: () => getCostFormatErrorMessage(t, currency, fractionDigits),
      }),
    notes: z.string().refine((value) => value.trim().length <= ACTIVITY_NOTES_MAX, {
      error: () => t('validation.notesMax', { max: ACTIVITY_NOTES_MAX }),
    }),
  });
}

export function toTripExpenseFormValues(
  expense?: TripExpenseDto,
  locale: AppLocale = getActiveLocale(),
): TripExpenseFormValues {
  if (expense) {
    return {
      title: expense.title,
      category: expense.category,
      costAmount: locale === 'en' ? expense.costAmount : expense.costAmount.replace('.', ','),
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
