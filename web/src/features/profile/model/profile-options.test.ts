import { describe, expect, it } from 'vitest';
import { i18next } from '@/shared/i18n';
import type { UserProfile } from '../api/profile-api';
import { getProfileOptions, needsOnboarding, TRAVEL_INTEREST_OPTIONS } from './profile-options';

const BASE_PROFILE: UserProfile = {
  birthDate: null,
  mobilityAccessibility: 'none',
  mobilityAccessibilityNote: null,
  travelInterests: [],
  preferredPace: null,
  onboardingCompletedAt: null,
  onboardingSkippedAt: null,
};

describe('profile-options', () => {
  it('defines all expected mobility, interest, and pace options', () => {
    const options = getProfileOptions(i18next.getFixedT('pt-BR', 'profile'));
    expect(options.mobility.map((item) => item.value)).toEqual([
      'none',
      'limited_walking',
      'wheelchair',
      'stroller',
      'other',
    ]);
    expect(options.pace.map((item) => item.value)).toEqual(['relaxed', 'balanced', 'intense']);
    expect(TRAVEL_INTEREST_OPTIONS.length).toBeGreaterThanOrEqual(6);
  });

  it('resolves canonical option values in an explicit locale', () => {
    const en = getProfileOptions(i18next.getFixedT('en', 'profile'));
    const ptBR = getProfileOptions(i18next.getFixedT('pt-BR', 'profile'));
    expect(en.pace).toContainEqual(
      expect.objectContaining({ value: 'balanced', label: 'Balanced' }),
    );
    expect(ptBR.pace).toContainEqual(
      expect.objectContaining({ value: 'balanced', label: 'Equilibrado' }),
    );
    expect(en.interests.map(({ id }) => id)).toEqual(TRAVEL_INTEREST_OPTIONS.map(({ id }) => id));
  });

  it('requires onboarding only when neither completed nor skipped', () => {
    expect(needsOnboarding(BASE_PROFILE)).toBe(true);
    expect(
      needsOnboarding({
        ...BASE_PROFILE,
        onboardingCompletedAt: '2026-11-27T18:00:00Z',
      }),
    ).toBe(false);
    expect(
      needsOnboarding({
        ...BASE_PROFILE,
        onboardingSkippedAt: '2026-11-27T18:00:00Z',
      }),
    ).toBe(false);
  });
});
