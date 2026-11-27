import { apiClient } from '@/shared/api/http-client';
import type { ActivityPlaceDto } from './activities-api';

export interface PlacePredictionDto {
  placeId: string;
  text: string;
  mainText: string;
  secondaryText: string | null;
  types: string[];
}

export interface PlaceAutocompletePayload {
  input: string;
  includedPrimaryTypes?: string[];
  sessionToken?: string;
}

interface PlaceAutocompleteResponseDto {
  suggestions: PlacePredictionDto[];
}

export async function autocompletePlaces(
  payload: PlaceAutocompletePayload,
  signal?: AbortSignal,
): Promise<PlacePredictionDto[]> {
  const { data } = await apiClient.post<PlaceAutocompleteResponseDto>(
    '/places/autocomplete',
    payload,
    { signal },
  );
  return data.suggestions;
}

export async function getPlaceDetails(
  placeId: string,
  sessionToken?: string,
  signal?: AbortSignal,
): Promise<ActivityPlaceDto> {
  const { data } = await apiClient.get<ActivityPlaceDto>(`/places/${encodeURIComponent(placeId)}`, {
    params: sessionToken ? { sessionToken } : undefined,
    signal,
  });
  return data;
}
