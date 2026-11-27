import { describe, expect, it } from 'vitest';
import {
  createProfileFormSchema,
  MAX_MOBILITY_NOTE_LENGTH,
  toProfileFormValues,
  toUpdateProfilePayload,
} from './profile-form-schema';

describe('profile-form-schema', () => {
  const schema = createProfileFormSchema('2026-11-27');

  it('accepts clean default values and valid populated profile values', () => {
    expect(
      schema.safeParse({
        birthDate: '',
        mobilityAccessibility: 'none',
        mobilityAccessibilityNote: '',
        travelInterests: [],
        preferredPace: '',
      }).success,
    ).toBe(true);

    expect(
      schema.safeParse({
        birthDate: '1992-06-15',
        mobilityAccessibility: 'limited_walking',
        mobilityAccessibilityNote: 'Preferir elevadores',
        travelInterests: ['nature', 'gastronomy'],
        preferredPace: 'balanced',
      }).success,
    ).toBe(true);
  });

  it('rejects future birth dates, dates before 1900, and oversized notes', () => {
    const futureResult = schema.safeParse({
      birthDate: '2026-11-28',
      mobilityAccessibility: 'none',
      mobilityAccessibilityNote: '',
      travelInterests: [],
      preferredPace: '',
    });
    expect(futureResult.success).toBe(false);

    const tooOldResult = schema.safeParse({
      birthDate: '1899-12-31',
      mobilityAccessibility: 'none',
      mobilityAccessibilityNote: '',
      travelInterests: [],
      preferredPace: '',
    });
    expect(tooOldResult.success).toBe(false);

    const longNoteResult = schema.safeParse({
      birthDate: '',
      mobilityAccessibility: 'other',
      mobilityAccessibilityNote: 'x'.repeat(MAX_MOBILITY_NOTE_LENGTH + 1),
      travelInterests: [],
      preferredPace: '',
    });
    expect(longNoteResult.success).toBe(false);
  });

  it('maps between UserProfile, ProfileFormValues, and UpdateUserProfilePayload', () => {
    const formValues = toProfileFormValues({
      birthDate: '1992-06-15',
      mobilityAccessibility: 'wheelchair',
      mobilityAccessibilityNote: 'Sem escadas',
      travelInterests: ['culture'],
      preferredPace: 'relaxed',
      onboardingCompletedAt: '2026-11-27T10:00:00Z',
      onboardingSkippedAt: null,
    });

    expect(formValues).toEqual({
      birthDate: '1992-06-15',
      mobilityAccessibility: 'wheelchair',
      mobilityAccessibilityNote: 'Sem escadas',
      travelInterests: ['culture'],
      preferredPace: 'relaxed',
    });

    expect(
      toUpdateProfilePayload(
        {
          birthDate: '   ',
          mobilityAccessibility: 'none',
          mobilityAccessibilityNote: '   ',
          travelInterests: ['nature'],
          preferredPace: '',
        },
        'complete',
      ),
    ).toEqual({
      birthDate: null,
      mobilityAccessibility: 'none',
      mobilityAccessibilityNote: null,
      travelInterests: ['nature'],
      preferredPace: null,
      onboardingAction: 'complete',
    });
  });
});
