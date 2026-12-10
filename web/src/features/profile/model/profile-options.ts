import type { TFunction } from 'i18next';
import { profile as ptBR } from '@/shared/i18n/catalogs/pt-BR/profile';
import type { MobilityAccessibility, TravelPace, UserProfile } from '../api/profile-api';
import type { TravelerAgeGroup } from '../api/saved-travelers-api';

export interface MobilityAccessibilityOption {
  value: MobilityAccessibility;
  label: string;
  description: string;
}

export interface TravelInterestOption {
  id: string;
  label: string;
}

export interface TravelPaceOption {
  value: TravelPace;
  label: string;
  description: string;
}

const age = ['none', 'child', 'teen', 'adult', 'older_adult'] as const;
export const TRAVELER_AGE_OPTIONS: readonly { value: TravelerAgeGroup | 'none'; label: string }[] =
  age.map((value) => ({ value, label: ptBR.options.age[value] }));
const mobility = ['none', 'limited_walking', 'wheelchair', 'stroller', 'other'] as const;
export const MOBILITY_ACCESSIBILITY_OPTIONS: readonly MobilityAccessibilityOption[] = mobility.map(
  (value) => ({ value, ...ptBR.options.mobility[value] }),
);
const interests = [
  'nature',
  'gastronomy',
  'culture',
  'history',
  'beaches',
  'adventure',
  'shopping',
  'family',
  'wellness',
  'nightlife',
] as const;
export const TRAVEL_INTEREST_OPTIONS: readonly TravelInterestOption[] = interests.map((id) => ({
  id,
  label: ptBR.options.interests[id],
}));
const pace = ['relaxed', 'balanced', 'intense'] as const;
export const TRAVEL_PACE_OPTIONS: readonly TravelPaceOption[] = pace.map((value) => ({
  value,
  ...ptBR.options.pace[value],
}));

export function getProfileOptions(t: TFunction<'profile'>) {
  return {
    age: age.map((value) => ({
      value,
      label: t(`options.age.${value}`),
    })),
    mobility: mobility.map((value) => ({
      value,
      label: t(`options.mobility.${value}.label`),
      description: t(`options.mobility.${value}.description`),
    })),
    interests: interests.map((id) => ({
      id,
      label: t(`options.interests.${id}`),
    })),
    pace: pace.map((value) => ({
      value,
      label: t(`options.pace.${value}.label`),
      description: t(`options.pace.${value}.description`),
    })),
  };
}

export function needsOnboarding(profile: UserProfile): boolean {
  return profile.onboardingCompletedAt === null && profile.onboardingSkippedAt === null;
}
