import { trips as source } from '@/shared/i18n/catalogs/pt-BR/trips';
import { i18next } from '@/shared/i18n/i18n';
import { DEFAULT_LOCALE, type AppLocale } from '@/shared/i18n/locales';
import type { BudgetTier, GroupComposition, TripPace, TripProfileDto } from '../api/trips-api';

export interface GroupCompositionOption {
  value: GroupComposition;
  label: string;
}

export interface BudgetTierOption {
  value: BudgetTier;
  label: string;
  description: string;
}

export interface TripPaceOption {
  value: TripPace;
  label: string;
  description: string;
}

export interface TripInterestOption {
  id: string;
  label: string;
}

export const EMPTY_TRIP_PROFILE: TripProfileDto = {
  travelerCount: null,
  namedTravelerCount: 0,
  manualTravelerCount: null,
  groupComposition: null,
  budgetTier: null,
  pace: null,
  tripInterests: [],
  groupConstraints: null,
};

export function getTripProfileOptions(locale: AppLocale) {
  const t = i18next.getFixedT(locale, 'trips');
  const groupComposition = (Object.keys(source.profileGroup) as GroupComposition[]).map(
    (value): GroupCompositionOption => ({ value, label: t(`profileGroup.${value}`) }),
  );
  const budgetTier = (Object.keys(source.profileBudget) as BudgetTier[]).map(
    (value): BudgetTierOption => ({
      value,
      label: t(`profileBudget.${value}.label`),
      description: t(`profileBudget.${value}.description`),
    }),
  );
  const pace = (Object.keys(source.profilePace) as TripPace[]).map((value): TripPaceOption => ({
    value,
    label: t(`profilePace.${value}.label`),
    description: t(`profilePace.${value}.description`),
  }));
  const interests = (
    Object.keys(source.profileInterest) as (keyof typeof source.profileInterest)[]
  ).map((id): TripInterestOption => ({ id, label: t(`profileInterest.${id}`) }));
  return { groupComposition, budgetTier, pace, interests };
}

const defaultOptions = getTripProfileOptions(DEFAULT_LOCALE);
export const GROUP_COMPOSITION_OPTIONS: readonly GroupCompositionOption[] =
  defaultOptions.groupComposition;
export const BUDGET_TIER_OPTIONS: readonly BudgetTierOption[] = defaultOptions.budgetTier;
export const TRIP_PACE_OPTIONS: readonly TripPaceOption[] = defaultOptions.pace;
export const TRIP_INTEREST_OPTIONS: readonly TripInterestOption[] = defaultOptions.interests;

export function hasTripProfileData(profile?: TripProfileDto | null): boolean {
  return countFilledTripProfileFields(profile) > 0;
}

export function countFilledTripProfileFields(profile?: TripProfileDto | null): number {
  if (!profile) {
    return 0;
  }

  let count = 0;
  if (profile.travelerCount !== null) count += 1;
  if (profile.groupComposition !== null) count += 1;
  if (profile.budgetTier !== null) count += 1;
  if (profile.pace !== null) count += 1;
  if (profile.tripInterests.length > 0) count += 1;
  if (profile.groupConstraints !== null && profile.groupConstraints.trim().length > 0) count += 1;
  return count;
}
