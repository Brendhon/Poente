import { getActiveLocale } from '@/shared/i18n/i18n';
import type { TFunction } from 'i18next';
import type { AppLocale } from '@/shared/i18n/locales';
import { z } from 'zod';
import {
  ACTIVITY_STATUSES,
  type ActivityDto,
  type ActivityMutationPayload,
  type ActivityPlaceDto,
  type ActivityStatus,
} from '../api/activities-api';
import { isValidActivitySubType } from './activity-categories';
import { DEFAULT_TRIP_CURRENCY } from './trip-form-schema';
import { formatTripDateRange, parseIsoDate } from './trip-dates';

export const ACTIVITY_TITLE_MAX = 200;
export const ACTIVITY_NOTES_MAX = 2000;

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export const ACTIVITY_TYPE_VALUES = [
  'accommodation',
  'transportation',
  'food',
  'leisure',
  'other',
] as const;

export function createCostPattern(fractionDigits = 2): RegExp {
  return new RegExp(
    fractionDigits === 0 ? '^[0-9]{1,12}$' : `^[0-9]{1,12}([.,][0-9]{1,${fractionDigits}})?$`,
  );
}

export function getCostFormatErrorMessage(
  t: TFunction<'trips'>,
  currency = DEFAULT_TRIP_CURRENCY,
  fractionDigits = 2,
): string {
  return fractionDigits === 0
    ? t('validation.wholeAmount', { currency })
    : t('validation.decimalAmount', { count: fractionDigits });
}

export interface ActivityFormValues {
  status: ActivityStatus;
  type: (typeof ACTIVITY_TYPE_VALUES)[number];
  subType: string;
  title: string;
  place: ActivityPlaceDto | null;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  notes: string;
  costAmount: string;
}

export interface TripDateBounds {
  startDate: string;
  endDate: string;
}

function normalizeTimeValue(raw: string | null | undefined): string {
  if (!raw) {
    return '';
  }
  const trimmed = raw.trim();
  return trimmed.length >= 5 ? trimmed.slice(0, 5) : trimmed;
}

export function createActivityFormSchema(
  t: TFunction<'trips'>,
  tripBounds: TripDateBounds,
  currency = DEFAULT_TRIP_CURRENCY,
  fractionDigits = 2,
  locale?: AppLocale,
) {
  const costPattern = createCostPattern(fractionDigits);

  const tripRange = () => formatTripDateRange(tripBounds.startDate, tripBounds.endDate, locale);

  return z
    .object({
      type: z.enum(ACTIVITY_TYPE_VALUES, { error: () => t('validation.invalidCategory') }),
      status: z.enum(ACTIVITY_STATUSES, { error: () => t('validation.invalidStatus') }),
      subType: z.string().trim(),
      title: z
        .string()
        .trim()
        .min(1, { error: () => t('validation.activityTitleRequired') })
        .max(ACTIVITY_TITLE_MAX, {
          error: () => t('validation.titleMax', { max: ACTIVITY_TITLE_MAX }),
        }),
      place: z.custom<ActivityPlaceDto | null>().nullable(),
      startDate: z
        .string()
        .trim()
        .min(1, { error: () => t('validation.startDateRequired') })
        .refine((value) => parseIsoDate(value) !== null, {
          error: () => t('validation.startDateInvalid'),
        }),
      endDate: z
        .string()
        .trim()
        .min(1, { error: () => t('validation.endDateRequired') })
        .refine((value) => parseIsoDate(value) !== null, {
          error: () => t('validation.endDateInvalid'),
        }),
      startTime: z
        .string()
        .trim()
        .refine((value) => value === '' || TIME_PATTERN.test(value), {
          error: () => t('validation.startTimeInvalid'),
        }),
      endTime: z
        .string()
        .trim()
        .refine((value) => value === '' || TIME_PATTERN.test(value), {
          error: () => t('validation.endTimeInvalid'),
        }),
      costAmount: z
        .string()
        .trim()
        .refine((value) => value === '' || costPattern.test(value), {
          error: () => getCostFormatErrorMessage(t, currency, fractionDigits),
        }),
      notes: z.string().refine((value) => value.trim().length <= ACTIVITY_NOTES_MAX, {
        error: () => t('validation.notesMax', { max: ACTIVITY_NOTES_MAX }),
      }),
    })
    .superRefine((values, ctx) => {
      if (!isValidActivitySubType(values.type, values.subType)) {
        ctx.addIssue({
          code: 'custom',
          path: ['subType'],
          message: t('validation.subtypeInvalid'),
        });
      }

      const tripStart = parseIsoDate(tripBounds.startDate);
      const tripEnd = parseIsoDate(tripBounds.endDate);
      const start = parseIsoDate(values.startDate);
      const end = parseIsoDate(values.endDate);

      if (start && tripStart && tripEnd && (start < tripStart || start > tripEnd)) {
        ctx.addIssue({
          code: 'custom',
          path: ['startDate'],
          message: t('validation.startDateWithinTrip', { range: tripRange() }),
        });
      }

      if (end && tripStart && tripEnd && (end < tripStart || end > tripEnd)) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: t('validation.endDateWithinTrip', { range: tripRange() }),
        });
      }

      if (start && end && end < start) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: t('validation.dateOrder'),
        });
      }

      const hasStartTime = values.startTime.trim() !== '';
      const hasEndTime = values.endTime.trim() !== '';

      if (hasEndTime && !hasStartTime) {
        ctx.addIssue({
          code: 'custom',
          path: ['startTime'],
          message: t('validation.startTimeRequired'),
        });
      }

      if (
        hasStartTime &&
        hasEndTime &&
        values.startDate === values.endDate &&
        values.endTime <= values.startTime
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['endTime'],
          message: t('validation.timeOrder'),
        });
      }
    });
}

export interface ToActivityFormValuesOptions {
  activity?: ActivityDto;
  tripStartDate: string;
  tripEndDate: string;
  prefillDate?: string | null;
  locale?: AppLocale;
}

export function toActivityFormValues({
  activity,
  tripStartDate,
  tripEndDate,
  prefillDate,
  locale = getActiveLocale(),
}: ToActivityFormValuesOptions): ActivityFormValues {
  if (activity) {
    const costAmount = activity.costAmount ?? '';
    return {
      type: activity.type,
      status: activity.status ?? 'idea',
      subType: activity.subType ?? '',
      title: activity.title,
      place: activity.place,
      startDate: activity.startDate,
      endDate: activity.endDate,
      startTime: normalizeTimeValue(activity.startTime),
      endTime: normalizeTimeValue(activity.endTime),
      notes: activity.notes ?? '',
      costAmount: locale === 'en' ? costAmount : costAmount.replace('.', ','),
    };
  }

  const normalizedPrefill = prefillDate?.trim() ?? '';
  const isValidPrefill =
    parseIsoDate(normalizedPrefill) !== null &&
    normalizedPrefill >= tripStartDate &&
    normalizedPrefill <= tripEndDate;

  const defaultDate = isValidPrefill ? normalizedPrefill : tripStartDate;

  return {
    type: 'leisure',
    status: 'idea',
    subType: '',
    title: '',
    place: null,
    startDate: defaultDate,
    endDate: defaultDate,
    startTime: '',
    endTime: '',
    notes: '',
    costAmount: '',
  };
}

export function toActivityMutationPayload(
  values: ActivityFormValues,
  includeStatus = true,
  costCurrency?: string,
): ActivityMutationPayload {
  const trimmedSubType = values.subType.trim();
  const trimmedStartTime = values.startTime.trim();
  const trimmedEndTime = values.endTime.trim();
  const trimmedNotes = values.notes.trim();

  return {
    type: values.type,
    ...(includeStatus ? { status: values.status } : {}),
    ...(costCurrency
      ? {
          cost: {
            amount: values.costAmount.trim().replace(',', '.') || null,
            currency: costCurrency,
          },
        }
      : {}),
    subType: trimmedSubType.length > 0 ? trimmedSubType : null,
    title: values.title.trim(),
    place: values.place,
    startDate: values.startDate,
    endDate: values.endDate,
    startTime: trimmedStartTime.length > 0 ? trimmedStartTime : null,
    endTime: trimmedEndTime.length > 0 ? trimmedEndTime : null,
    notes: trimmedNotes.length > 0 ? trimmedNotes : null,
  };
}
