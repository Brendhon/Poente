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

export const GROUP_COMPOSITION_OPTIONS: readonly GroupCompositionOption[] = [
  { value: 'solo', label: 'Sozinho' },
  { value: 'couple', label: 'Casal' },
  { value: 'family_with_kids', label: 'Família com crianças' },
  { value: 'friends', label: 'Amigos' },
  { value: 'group', label: 'Grupo' },
];

export const BUDGET_TIER_OPTIONS: readonly BudgetTierOption[] = [
  {
    value: 'budget',
    label: 'Econômico',
    description: 'Priorizar opções gratuitas, transporte público e boa relação custo-benefício.',
  },
  {
    value: 'moderate',
    label: 'Moderado',
    description: 'Equilíbrio entre conforto e gastos controlados no dia a dia.',
  },
  {
    value: 'comfort',
    label: 'Conforto',
    description: 'Hospedagens bem localizadas, restaurantes selecionados e deslocamentos práticos.',
  },
  {
    value: 'luxury',
    label: 'Luxo',
    description: 'Experiências exclusivas, alta gastronomia e máximo conforto.',
  },
];

export const TRIP_PACE_OPTIONS: readonly TripPaceOption[] = [
  {
    value: 'relaxed',
    label: 'Tranquilo',
    description: 'Poucos compromissos por dia e tempo livre sem pressa.',
  },
  {
    value: 'balanced',
    label: 'Equilibrado',
    description: 'Bom ritmo entre passeios principais e pausas para descanso.',
  },
  {
    value: 'intense',
    label: 'Intenso',
    description: 'Aproveitar ao máximo cada turno com agenda cheia.',
  },
];

export const TRIP_INTEREST_OPTIONS: readonly TripInterestOption[] = [
  { id: 'nature', label: 'Natureza' },
  { id: 'gastronomy', label: 'Gastronomia' },
  { id: 'culture', label: 'Cultura e museus' },
  { id: 'history', label: 'História' },
  { id: 'beaches', label: 'Praias' },
  { id: 'adventure', label: 'Aventura' },
  { id: 'shopping', label: 'Compras' },
  { id: 'family', label: 'Família' },
  { id: 'wellness', label: 'Bem-estar' },
  { id: 'nightlife', label: 'Vida noturna' },
];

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
