import { describe, expect, it } from 'vitest';
import type { UserProfile } from '../api/profile-api';
import {
  MOBILITY_ACCESSIBILITY_OPTIONS,
  needsOnboarding,
  TRAVEL_INTEREST_OPTIONS,
  TRAVEL_PACE_OPTIONS,
} from './profile-options';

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
    expect(MOBILITY_ACCESSIBILITY_OPTIONS.map((item) => item.value)).toEqual([
      'none',
      'limited_walking',
      'wheelchair',
      'stroller',
      'other',
    ]);
    expect(TRAVEL_PACE_OPTIONS.map((item) => item.value)).toEqual([
      'relaxed',
      'balanced',
      'intense',
    ]);
    expect(TRAVEL_INTEREST_OPTIONS.length).toBeGreaterThanOrEqual(6);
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
