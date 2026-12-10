import type { TFunction } from 'i18next';
import { profile as ptBR } from '@/shared/i18n/catalogs/pt-BR/profile';
import type { UserProfile } from '../api/profile-api';

export interface TravelInterestOption {
  id: string;
  label: string;
}

const age = ['none', 'child', 'teen', 'adult', 'older_adult'] as const;
const mobility = ['none', 'limited_walking', 'wheelchair', 'stroller', 'other'] as const;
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
