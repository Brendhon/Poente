import { z } from 'zod';
import type {
  MobilityAccessibility,
  OnboardingAction,
  TravelPace,
  UpdateUserProfilePayload,
  UserProfile,
} from '../api/profile-api';

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const MIN_BIRTH_DATE_ISO = '1900-01-01';
export const MAX_MOBILITY_NOTE_LENGTH = 500;
export const MAX_TRAVEL_INTERESTS = 20;

const MOBILITY_VALUES = ['none', 'limited_walking', 'wheelchair', 'stroller', 'other'] as const;
const PACE_VALUES = ['relaxed', 'balanced', 'intense'] as const;

export function getTodayLocalIsoDate(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isValidCalendarDate(iso: string): boolean {
  const match = ISO_DATE_PATTERN.exec(iso.trim());
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day
  );
}

export function createProfileFormSchema(todayIso: string = getTodayLocalIsoDate()) {
  return z.object({
    birthDate: z
      .string()
      .trim()
      .refine((value) => value === '' || isValidCalendarDate(value), {
        message: 'Informe uma data de nascimento válida.',
      })
      .refine((value) => value === '' || value >= MIN_BIRTH_DATE_ISO, {
        message: 'A data de nascimento deve ser a partir de 1900.',
      })
      .refine((value) => value === '' || value <= todayIso, {
        message: 'A data de nascimento não pode estar no futuro.',
      }),
    mobilityAccessibility: z.enum(MOBILITY_VALUES),
    mobilityAccessibilityNote: z
      .string()
      .max(
        MAX_MOBILITY_NOTE_LENGTH,
        `A observação deve ter no máximo ${MAX_MOBILITY_NOTE_LENGTH} caracteres.`,
      ),
    travelInterests: z
      .array(z.string())
      .max(MAX_TRAVEL_INTERESTS, `Selecione no máximo ${MAX_TRAVEL_INTERESTS} interesses.`),
    preferredPace: z.union([z.literal(''), z.enum(PACE_VALUES)]),
  });
}

export const profileFormSchema = createProfileFormSchema();

export type ProfileFormValues = z.infer<typeof profileFormSchema>;

export const DEFAULT_PROFILE_FORM_VALUES: ProfileFormValues = {
  birthDate: '',
  mobilityAccessibility: 'none',
  mobilityAccessibilityNote: '',
  travelInterests: [],
  preferredPace: '',
};

export function toProfileFormValues(profile: UserProfile): ProfileFormValues {
  return {
    birthDate: profile.birthDate ?? '',
    mobilityAccessibility: profile.mobilityAccessibility,
    mobilityAccessibilityNote: profile.mobilityAccessibilityNote ?? '',
    travelInterests: [...profile.travelInterests],
    preferredPace: profile.preferredPace ?? '',
  };
}

export function toUpdateProfilePayload(
  values: ProfileFormValues,
  onboardingAction?: OnboardingAction,
): UpdateUserProfilePayload {
  const trimmedNote = values.mobilityAccessibilityNote.trim();
  const normalizedBirthDate = values.birthDate.trim();

  return {
    birthDate: normalizedBirthDate === '' ? null : normalizedBirthDate,
    mobilityAccessibility: values.mobilityAccessibility as MobilityAccessibility,
    mobilityAccessibilityNote: trimmedNote === '' ? null : trimmedNote,
    travelInterests: values.travelInterests,
    preferredPace: values.preferredPace === '' ? null : (values.preferredPace as TravelPace),
    ...(onboardingAction ? { onboardingAction } : {}),
  };
}
