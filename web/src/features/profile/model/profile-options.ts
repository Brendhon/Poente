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

export const TRAVELER_AGE_OPTIONS = [
  { value: 'none', label: 'Não informada' },
  { value: 'child', label: '0 a 12 anos' },
  { value: 'teen', label: '13 a 17 anos' },
  { value: 'adult', label: '18 a 59 anos' },
  { value: 'older_adult', label: '60 anos ou mais' },
] as const satisfies readonly { value: TravelerAgeGroup | 'none'; label: string }[];

export const MOBILITY_ACCESSIBILITY_OPTIONS: readonly MobilityAccessibilityOption[] = [
  {
    value: 'none',
    label: 'Sem restrições',
    description: 'Caminhadas, escadas e deslocamentos variados.',
  },
  {
    value: 'limited_walking',
    label: 'Caminhadas curtas',
    description: 'Preferir trajetos mais curtos e pausas frequentes.',
  },
  {
    value: 'wheelchair',
    label: 'Cadeira de rodas',
    description: 'Priorizar locais e acessos sem degraus ou barreiras.',
  },
  {
    value: 'stroller',
    label: 'Carrinho de bebê',
    description: 'Favorecer rampas, elevadores e deslocamentos práticos.',
  },
  {
    value: 'other',
    label: 'Outra necessidade',
    description: 'Descreva no campo abaixo para ajustar recomendações.',
  },
];

export const TRAVEL_INTEREST_OPTIONS: readonly TravelInterestOption[] = [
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

export const TRAVEL_PACE_OPTIONS: readonly TravelPaceOption[] = [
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

export function needsOnboarding(profile: UserProfile): boolean {
  return profile.onboardingCompletedAt === null && profile.onboardingSkippedAt === null;
}
