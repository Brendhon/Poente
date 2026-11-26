import { z } from 'zod';
import type { TripCountryDto, TripDto, TripMutationPayload } from '../api/trips-api';
import { findCountryByCode, isValidCountryCode } from './countries';
import { parseIsoDate } from './trip-dates';

export const TRIP_NAME_MIN = 3;
export const TRIP_NAME_MAX = 100;
export const TRIP_DESCRIPTION_MIN = 10;
export const TRIP_DESCRIPTION_MAX = 1000;
export const TRIP_DESTINATIONS_MAX = 20;
export const TRIP_DESTINATION_MAX_LENGTH = 100;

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
  const seen = new Set(current.map((item) => item.trim().toLocaleLowerCase('pt-BR')));
  const next = [...current];

  for (const rawItem of incoming) {
    const cleaned = rawItem.trim();
    if (!cleaned) {
      continue;
    }
    const key = cleaned.toLocaleLowerCase('pt-BR');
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

export function toTripFormValues(trip?: TripDto): TripFormValues {
  return {
    name: trip?.name ?? '',
    countryCode: trip?.country.code ?? '',
    startDate: trip?.startDate ?? '',
    endDate: trip?.endDate ?? '',
    destinations: trip?.destinations ?? [],
    description: trip?.description ?? '',
  };
}

export function toTripMutationPayload(
  values: TripFormValues,
  fallbackCountry?: TripCountryDto | null,
): TripMutationPayload {
  const trimmedDescription = values.description.trim();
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
  };
}
