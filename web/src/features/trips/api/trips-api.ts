import { apiClient } from '@/shared/api/http-client';

export type TripStatus = 'past' | 'active' | 'future';
export type TripFilter = 'all' | TripStatus;

export type GroupComposition = 'solo' | 'couple' | 'family_with_kids' | 'friends' | 'group';
export type BudgetTier = 'budget' | 'moderate' | 'comfort' | 'luxury';
export type TripPace = 'relaxed' | 'balanced' | 'intense';

export interface TripProfileDto {
  travelerCount: number | null;
  namedTravelerCount: number;
  manualTravelerCount: number | null;
  groupComposition: GroupComposition | null;
  budgetTier: BudgetTier | null;
  pace: TripPace | null;
  tripInterests: string[];
  groupConstraints: string | null;
}

export interface TripProfilePayload {
  travelerCount: number | null;
  manualTravelerCount?: number;
  groupComposition: GroupComposition | null;
  budgetTier: BudgetTier | null;
  pace: TripPace | null;
  tripInterests: string[];
  groupConstraints: string | null;
}

export type TravelerAgeGroup = 'child' | 'teen' | 'adult' | 'older_adult';

export interface TravelerPayload {
  name: string;
  ageGroup: TravelerAgeGroup | null;
  notes: string | null;
}

export interface TravelerDto extends TravelerPayload {
  id: string;
}

export interface TravelerRosterDto {
  items: TravelerDto[];
  manualTravelerCount: number | null;
}

export interface TripCountryDto {
  code: string;
  name: string;
}

export interface TripDto {
  id: string;
  name: string;
  description: string | null;
  country: TripCountryDto;
  destinations: string[];
  startDate: string;
  endDate: string;
  status: TripStatus;
  profile: TripProfileDto;
  createdAt: string;
  updatedAt: string;
}

export interface TripPageDto {
  items: TripDto[];
  total: number;
  page: number;
  size: number;
}

export interface TripMutationPayload {
  name: string;
  description: string | null;
  country: TripCountryDto;
  destinations: string[];
  startDate: string;
  endDate: string;
  profile: TripProfilePayload;
}

export type CreateTripPayload = TripMutationPayload & { travelers?: TravelerPayload[] };

export interface ListTripsParams {
  filter: TripFilter;
  page: number;
  size: number;
  today: string;
}

export async function listTrips(
  params: ListTripsParams,
  signal?: AbortSignal,
): Promise<TripPageDto> {
  const { data } = await apiClient.get<TripPageDto>('/trips', {
    params,
    signal,
  });
  return data;
}

export async function getTrip(
  tripId: string,
  today: string,
  signal?: AbortSignal,
): Promise<TripDto> {
  const { data } = await apiClient.get<TripDto>(`/trips/${encodeURIComponent(tripId)}`, {
    params: { today },
    signal,
  });
  return data;
}

export async function createTrip(payload: CreateTripPayload): Promise<TripDto> {
  const { data } = await apiClient.post<TripDto>('/trips', payload);
  return data;
}

export async function updateTrip(tripId: string, payload: TripMutationPayload): Promise<TripDto> {
  const { data } = await apiClient.put<TripDto>(`/trips/${encodeURIComponent(tripId)}`, payload);
  return data;
}

export async function deleteTrip(tripId: string): Promise<void> {
  await apiClient.delete(`/trips/${encodeURIComponent(tripId)}`);
}

function travelerPath(tripId: string, travelerId?: string) {
  const path = `/trips/${encodeURIComponent(tripId)}/travelers`;
  return travelerId ? `${path}/${encodeURIComponent(travelerId)}` : path;
}

export async function listTripTravelers(tripId: string, signal: AbortSignal) {
  const { data } = await apiClient.get<TravelerRosterDto>(travelerPath(tripId), { signal });
  return data;
}

export async function saveTripTraveler(
  tripId: string,
  payload: TravelerPayload,
  travelerId?: string,
  alreadyCounted = false,
) {
  const result = travelerId
    ? await apiClient.put<TravelerDto>(travelerPath(tripId, travelerId), payload)
    : await apiClient.post<TravelerDto>(
        travelerPath(tripId),
        alreadyCounted ? { ...payload, alreadyCounted } : payload,
      );
  return result.data;
}

export async function removeTripTraveler(tripId: string, travelerId: string) {
  await apiClient.delete(travelerPath(tripId, travelerId));
}
