import { z } from 'zod';
import { readApiError } from '@/shared/api/error-reader';
import { getIntlLocale } from '@/shared/i18n/formatting';
import type {
  CreateTripPayload,
  DraftTraveler,
  TripCountryDto,
  TripDto,
  TripMutationPayload,
} from '../api/trips-api';
import { findCountryByCode, isValidCountryCode } from './countries';
import { parseIsoDate } from './trip-dates';

export const DEFAULT_TRIP_CURRENCY = 'BRL';
export const TRIP_NAME_MIN = 3;
export const TRIP_NAME_MAX = 100;
export const TRIP_DESCRIPTION_MIN = 10;
export const TRIP_DESCRIPTION_MAX = 1000;
export const TRIP_DESTINATIONS_MAX = 20;
export const TRIP_DESTINATION_MAX_LENGTH = 100;
export const TRIP_TRAVELER_COUNT_MIN = 1;
export const TRIP_TRAVELER_COUNT_MAX = 99;
export const TRIP_INTERESTS_MAX = 20;
export const TRIP_INTEREST_MAX_LENGTH = 50;
export const TRIP_GROUP_CONSTRAINTS_MAX = 500;

export function parseDestinationInput(raw: string): string[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

export function mergeDestinations(
  current: readonly string[],
  incoming: readonly string[],
): string[] {
  const intlLocale = getIntlLocale();
  const seen = new Set(current.map((item) => item.trim().toLocaleLowerCase(intlLocale)));
  const next = [...current];

  for (const rawItem of incoming) {
    const cleaned = rawItem.trim();
    if (!cleaned) {
      continue;
    }
    const key = cleaned.toLocaleLowerCase(intlLocale);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    next.push(cleaned);
  }

  return next;
}

const destinationItemSchema = z
  .string()
  .trim()
  .min(1, 'Cada destino deve ter pelo menos 1 caractere.')
  .max(
    TRIP_DESTINATION_MAX_LENGTH,
    `Cada destino deve ter no máximo ${TRIP_DESTINATION_MAX_LENGTH} caracteres.`,
  );

export const tripFormSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(TRIP_NAME_MIN, `O nome deve ter pelo menos ${TRIP_NAME_MIN} caracteres.`)
      .max(TRIP_NAME_MAX, `O nome deve ter no máximo ${TRIP_NAME_MAX} caracteres.`),
    defaultCurrency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, 'Informe um código de moeda válido, como BRL ou EUR.'),
    countryCode: z
      .string()
      .trim()
      .min(1, 'Selecione o país principal da viagem.')
      .refine((value) => isValidCountryCode(value) || /^[A-Z]{2}$/.test(value), {
        message: 'Selecione um país válido.',
      }),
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
    destinations: z
      .array(destinationItemSchema)
      .max(TRIP_DESTINATIONS_MAX, `Adicione no máximo ${TRIP_DESTINATIONS_MAX} destinos.`),
    description: z
      .string()
      .refine(
        (value) => {
          const trimmed = value.trim();
          return trimmed.length === 0 || trimmed.length >= TRIP_DESCRIPTION_MIN;
        },
        {
          message: `A descrição deve ter pelo menos ${TRIP_DESCRIPTION_MIN} caracteres ou ficar vazia.`,
        },
      )
      .refine((value) => value.trim().length <= TRIP_DESCRIPTION_MAX, {
        message: `A descrição deve ter no máximo ${TRIP_DESCRIPTION_MAX} caracteres.`,
      }),
    travelerCount: z
      .string()
      .trim()
      .refine(
        (value) => {
          if (value.length === 0) {
            return true;
          }
          if (!/^\d+$/.test(value)) {
            return false;
          }
          const parsed = Number(value);
          return parsed >= TRIP_TRAVELER_COUNT_MIN && parsed <= TRIP_TRAVELER_COUNT_MAX;
        },
        {
          message: `Informe um número inteiro entre ${TRIP_TRAVELER_COUNT_MIN} e ${TRIP_TRAVELER_COUNT_MAX}.`,
        },
      ),
    groupComposition: z.enum(['', 'solo', 'couple', 'family_with_kids', 'friends', 'group']),
    budgetTier: z.enum(['', 'budget', 'moderate', 'comfort', 'luxury']),
    pace: z.enum(['', 'relaxed', 'balanced', 'intense']),
    tripInterests: z
      .array(
        z
          .string()
          .trim()
          .min(1)
          .max(
            TRIP_INTEREST_MAX_LENGTH,
            `Cada interesse deve ter no máximo ${TRIP_INTEREST_MAX_LENGTH} caracteres.`,
          ),
      )
      .max(TRIP_INTERESTS_MAX, `Selecione no máximo ${TRIP_INTERESTS_MAX} interesses.`),
    groupConstraints: z
      .string()
      .refine((value) => value.trim().length <= TRIP_GROUP_CONSTRAINTS_MAX, {
        message: `As restrições devem ter no máximo ${TRIP_GROUP_CONSTRAINTS_MAX} caracteres.`,
      }),
  })
  .superRefine((values, ctx) => {
    const start = parseIsoDate(values.startDate);
    const end = parseIsoDate(values.endDate);
    if (start && end && end < start) {
      ctx.addIssue({
        code: 'custom',
        path: ['endDate'],
        message: 'A data de término deve ser igual ou posterior à data de início.',
      });
    }
  });

export type TripFormValues = z.infer<typeof tripFormSchema>;

/** The unnamed-traveler count field value: the manual count when set, else the trip total. */
export function toManualTravelerCountValue(trip?: TripDto): string {
  const profile = trip?.profile;
  return String(
    (profile?.manualTravelerCount === undefined
      ? profile?.travelerCount
      : profile.manualTravelerCount) ?? '',
  );
}

export function toTripFormValues(trip?: TripDto): TripFormValues {
  const profile = trip?.profile;
  return {
    name: trip?.name ?? '',
    defaultCurrency: trip?.defaultCurrency ?? DEFAULT_TRIP_CURRENCY,
    countryCode: trip?.country.code ?? '',
    startDate: trip?.startDate ?? '',
    endDate: trip?.endDate ?? '',
    destinations: trip?.destinations ?? [],
    description: trip?.description ?? '',
    travelerCount: toManualTravelerCountValue(trip),
    groupComposition: profile?.groupComposition ?? '',
    budgetTier: profile?.budgetTier ?? '',
    pace: profile?.pace ?? '',
    tripInterests: profile?.tripInterests ?? [],
    groupConstraints: profile?.groupConstraints ?? '',
  };
}

export function toTripMutationPayload(
  values: TripFormValues,
  fallbackCountry?: TripCountryDto | null,
): TripMutationPayload {
  const trimmedDescription = values.description.trim();
  const trimmedTravelerCount = values.travelerCount.trim();
  const trimmedConstraints = values.groupConstraints.trim();
  const country = findCountryByCode(values.countryCode, fallbackCountry) ?? {
    code: values.countryCode.trim().toUpperCase(),
    name: values.countryCode.trim().toUpperCase(),
  };

  return {
    name: values.name.trim(),
    description: trimmedDescription.length > 0 ? trimmedDescription : null,
    country,
    destinations: values.destinations.map((item) => item.trim()).filter(Boolean),
    startDate: values.startDate,
    endDate: values.endDate,
    profile: {
      travelerCount: trimmedTravelerCount.length > 0 ? Number(trimmedTravelerCount) : null,
      groupComposition: values.groupComposition || null,
      budgetTier: values.budgetTier || null,
      pace: values.pace || null,
      tripInterests: values.tripInterests.map((item) => item.trim()).filter(Boolean),
      groupConstraints: trimmedConstraints.length > 0 ? trimmedConstraints : null,
    },
  };
}

export function toTripFormPayload({
  values,
  country,
  defaultCurrencyDirty,
  mode,
  countIsDirty,
  roster,
}: {
  values: TripFormValues;
  country?: TripCountryDto;
  defaultCurrencyDirty: boolean;
  mode: 'create' | 'edit';
  countIsDirty: boolean;
  roster: readonly DraftTraveler[];
}): CreateTripPayload {
  const payload: CreateTripPayload = toTripMutationPayload(values, country);
  if (defaultCurrencyDirty) payload.defaultCurrency = values.defaultCurrency;
  if (mode === 'edit' && countIsDirty) {
    payload.profile.manualTravelerCount = Number(values.travelerCount);
  }
  if (mode === 'create' && roster.length) {
    payload.travelers = roster.map(
      ({
        reuse,
        name,
        ageGroup,
        notes,
        preferredPace,
        mobilityAccessibility,
        travelInterests,
        saveForFuture,
      }) =>
        reuse
          ? { reuse }
          : {
              name,
              ageGroup,
              notes,
              preferredPace,
              mobilityAccessibility,
              travelInterests,
              saveForFuture,
            },
    );
  }
  return payload;
}

export function isTravelerReviewRecoverable(cause: unknown, payload: CreateTripPayload): boolean {
  const error = readApiError(cause);
  return (
    error.kind === 'api' &&
    (error.code === 'TRAVELER_REVIEW_STALE' || error.status === 404) &&
    (payload.travelers?.some((item) => 'reuse' in item) ?? false)
  );
}
