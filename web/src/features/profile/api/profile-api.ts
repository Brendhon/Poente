import { apiClient } from '@/shared/api/http-client';

export async function createAccountDeletionChallenge(signal: AbortSignal): Promise<string> {
  const { data } = await apiClient.post<{ nonce: string }>(
    '/auth/me/deletion/challenge',
    undefined,
    {
      signal,
    },
  );
  return data.nonce;
}

export async function deleteAccount(idToken: string): Promise<void> {
  await apiClient.post('/auth/me/deletion', { idToken, confirmed: true });
}

export type MobilityAccessibility =
  'none' | 'limited_walking' | 'wheelchair' | 'stroller' | 'other';

export type TravelPace = 'relaxed' | 'balanced' | 'intense';

export type OnboardingAction = 'complete' | 'skip';

export interface UserProfile {
  birthDate: string | null;
  mobilityAccessibility: MobilityAccessibility;
  mobilityAccessibilityNote: string | null;
  travelInterests: string[];
  preferredPace: TravelPace | null;
  onboardingCompletedAt: string | null;
  onboardingSkippedAt: string | null;
}

export interface UpdateUserProfilePayload {
  birthDate: string | null;
  mobilityAccessibility: MobilityAccessibility;
  mobilityAccessibilityNote: string | null;
  travelInterests: string[];
  preferredPace: TravelPace | null;
  onboardingAction?: OnboardingAction;
}

interface UserProfileDto {
  birthDate?: string | null;
  mobilityAccessibility?: MobilityAccessibility;
  mobilityAccessibilityNote?: string | null;
  travelInterests?: string[] | null;
  preferredPace?: TravelPace | null;
  onboardingCompletedAt?: string | null;
  onboardingSkippedAt?: string | null;
}

function mapUserProfile(dto: UserProfileDto): UserProfile {
  return {
    birthDate: dto.birthDate ?? null,
    mobilityAccessibility: dto.mobilityAccessibility ?? 'none',
    mobilityAccessibilityNote: dto.mobilityAccessibilityNote ?? null,
    travelInterests: Array.isArray(dto.travelInterests) ? dto.travelInterests : [],
    preferredPace: dto.preferredPace ?? null,
    onboardingCompletedAt: dto.onboardingCompletedAt ?? null,
    onboardingSkippedAt: dto.onboardingSkippedAt ?? null,
  };
}

export async function getUserProfile(signal?: AbortSignal): Promise<UserProfile> {
  const { data } = await apiClient.get<UserProfileDto>('/profile', { signal });
  return mapUserProfile(data);
}

export async function updateUserProfile(payload: UpdateUserProfilePayload): Promise<UserProfile> {
  const { data } = await apiClient.put<UserProfileDto>('/profile', payload);
  return mapUserProfile(data);
}
