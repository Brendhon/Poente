import { apiClient } from '@/shared/api/http-client';
import { getActiveLocale, type AppLocale } from '@/shared/i18n';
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
    { signal, headers: { 'Accept-Language': getActiveLocale() } },
  );
  return data.suggestions;
}

export async function getPlaceDetails(
  placeId: string,
  sessionToken?: string,
  signal?: AbortSignal,
  locale: AppLocale = getActiveLocale(),
): Promise<ActivityPlaceDto> {
  const { data } = await apiClient.get<ActivityPlaceDto>(`/places/${encodeURIComponent(placeId)}`, {
    params: sessionToken ? { sessionToken } : undefined,
    headers: { 'Accept-Language': locale },
    signal,
  });
  return data;
}

export interface PlacePhotoAuthorDto {
  displayName: string;
  uri: string | null;
}

/** A short-lived image URL; never store it. */
export interface PlacePhotoDto {
  uri: string;
  widthPx: number | null;
  heightPx: number | null;
  authors: PlacePhotoAuthorDto[];
}

/** `budgetExhausted`: the monthly photo budget stopped the list short; photos return next month. */
export interface PlacePhotosResponseDto {
  photos: PlacePhotoDto[];
  budgetExhausted: boolean;
}

export async function getPlacePhotos(
  placeId: string,
  signal?: AbortSignal,
): Promise<PlacePhotosResponseDto> {
  const { data } = await apiClient.get<PlacePhotosResponseDto>(
    `/places/${encodeURIComponent(placeId)}/photos`,
    { signal, headers: { 'Accept-Language': getActiveLocale() } },
  );
  return { photos: data.photos, budgetExhausted: data.budgetExhausted === true };
}
