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
  currency = DEFAULT_TRIP_CURRENCY,
  fractionDigits = 2,
): string {
  return fractionDigits === 0
    ? `Informe um valor inteiro de até 12 dígitos em ${currency}.`
    : `Informe um valor de até 12 dígitos inteiros e ${fractionDigits} casas decimais.`;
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
  tripBounds: TripDateBounds,
  currency = DEFAULT_TRIP_CURRENCY,
  fractionDigits = 2,
) {
  const costPattern = createCostPattern(fractionDigits);
  const rangeLabel = formatTripDateRange(tripBounds.startDate, tripBounds.endDate);

  return z
    .object({
      type: z.enum(ACTIVITY_TYPE_VALUES),
      status: z.enum(ACTIVITY_STATUSES),
      subType: z.string().trim(),
      title: z
        .string()
        .trim()
        .min(1, 'Informe um título para a atividade.')
        .max(ACTIVITY_TITLE_MAX, `O título deve ter no máximo ${ACTIVITY_TITLE_MAX} caracteres.`),
      place: z.custom<ActivityPlaceDto | null>().nullable(),
      startDate: z
        .string()
        .trim()
        .min(1, 'Informe a data de início.')
        .refine((value) => parseIsoDate(value) !== null, {
          message: 'Informe uma data de início válida.',
        }),
      endDate: z
        .string()
        .trim()
        .min(1, 'Informe a data de término.')
        .refine((value) => parseIsoDate(value) !== null, {
          message: 'Informe uma data de término válida.',
        }),
      startTime: z
        .string()
        .trim()
        .refine((value) => value === '' || TIME_PATTERN.test(value), {
          message: 'Informe um horário de início válido (HH:mm).',
        }),
      endTime: z
        .string()
        .trim()
        .refine((value) => value === '' || TIME_PATTERN.test(value), {
          message: 'Informe um horário de término válido (HH:mm).',
        }),
      costAmount: z
        .string()
        .trim()
        .refine((value) => value === '' || costPattern.test(value), {
          message: getCostFormatErrorMessage(currency, fractionDigits),
        }),
      notes: z.string().refine((value) => value.trim().length <= ACTIVITY_NOTES_MAX, {
        message: `As notas devem ter no máximo ${ACTIVITY_NOTES_MAX} caracteres.`,
      }),
    })
    .superRefine((values, ctx) => {
      if (!isValidActivitySubType(values.type, values.subType)) {
        ctx.addIssue({
          code: 'custom',
          path: ['subType'],
          message: 'Selecione um subtipo compatível com a categoria escolhida.',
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
          message: `A data de início deve estar dentro do período da viagem (${rangeLabel}).`,
        });
      }

      if (end && tripStart && tripEnd && (end < tripStart || end > tripEnd)) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: `A data de término deve estar dentro do período da viagem (${rangeLabel}).`,
        });
      }

      if (start && end && end < start) {
        ctx.addIssue({
          code: 'custom',
          path: ['endDate'],
          message: 'A data de término deve ser igual ou posterior à data de início.',
        });
      }

      const hasStartTime = values.startTime.trim() !== '';
      const hasEndTime = values.endTime.trim() !== '';

      if (hasEndTime && !hasStartTime) {
        ctx.addIssue({
          code: 'custom',
          path: ['startTime'],
          message: 'Informe o horário de início quando definir um horário de término.',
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
          message: 'No mesmo dia, o horário de término deve ser posterior ao horário de início.',
        });
      }
    });
}

export interface ToActivityFormValuesOptions {
  activity?: ActivityDto;
  tripStartDate: string;
  tripEndDate: string;
  prefillDate?: string | null;
}

export function toActivityFormValues({
  activity,
  tripStartDate,
  tripEndDate,
  prefillDate,
}: ToActivityFormValuesOptions): ActivityFormValues {
  if (activity) {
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
      costAmount: activity.costAmount?.replace('.', ',') ?? '',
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
