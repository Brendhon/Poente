import { describe, expect, it } from 'vitest';
import {
  countFilledTripProfileFields,
  EMPTY_TRIP_PROFILE,
  hasTripProfileData,
} from './trip-profile-options';

describe('trip-profile-options', () => {
  it('returns zero filled fields for undefined or empty profile', () => {
    expect(countFilledTripProfileFields(undefined)).toBe(0);
    expect(countFilledTripProfileFields(null)).toBe(0);
    expect(countFilledTripProfileFields(EMPTY_TRIP_PROFILE)).toBe(0);
    expect(hasTripProfileData(EMPTY_TRIP_PROFILE)).toBe(false);
  });

  it('counts each populated profile dimension and ignores blank constraints', () => {
    expect(
      countFilledTripProfileFields({
        travelerCount: 2,
        namedTravelerCount: 0,
        manualTravelerCount: 2,
        groupComposition: 'couple',
        budgetTier: null,
        pace: null,
        tripInterests: [],
        groupConstraints: '   ',
      }),
    ).toBe(2);

    expect(
      hasTripProfileData({
        travelerCount: null,
        namedTravelerCount: 0,
        manualTravelerCount: null,
        groupComposition: null,
        budgetTier: null,
        pace: 'relaxed',
        tripInterests: ['gastronomy'],
        groupConstraints: 'Sem escadas',
      }),
    ).toBe(true);
  });
});
