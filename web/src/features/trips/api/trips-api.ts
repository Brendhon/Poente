import { getSavedTraveler, listSavedTravelers } from '@/features/profile';
import { readApiError } from '@/shared/api/error-reader';
import type { ReviewedTraveler, TravelerCandidate, TravelerDetails } from '@/features/profile';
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

export type TravelerPayload = TravelerDetails & { saveForFuture?: boolean };

export interface TravelerDto extends TravelerPayload {
  id: string;
  personKey?: string;
}

export interface DraftTraveler extends TravelerDto {
  reuse?: ReviewedTraveler;
  reuseUnavailable?: boolean;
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
  defaultCurrency: string;
  currencyFractionDigits: number;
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
  defaultCurrency?: string;
  shiftActivities?: boolean;
}

export type CreateTripPayload = TripMutationPayload & {
  travelers?: (TravelerPayload | { reuse: ReviewedTraveler })[];
};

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
    ? await apiClient.put<TravelerDto>(travelerPath(tripId, travelerId), {
        name: payload.name,
        ageGroup: payload.ageGroup,
        notes: payload.notes,
        preferences: {
          preferredPace: payload.preferredPace,
          mobilityAccessibility: payload.mobilityAccessibility,
          travelInterests: payload.travelInterests,
        },
      })
    : await apiClient.post<TravelerDto>(
        travelerPath(tripId),
        alreadyCounted ? { ...payload, alreadyCounted } : payload,
      );
  return result.data;
}

export async function removeTripTraveler(tripId: string, travelerId: string) {
  await apiClient.delete(travelerPath(tripId, travelerId));
}

export interface TravelerSource {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
}

export async function listTravelerSources(q: string, page: number, signal?: AbortSignal) {
  const { data } = await apiClient.get<Omit<TripPageDto, 'items'> & { items: TravelerSource[] }>(
    '/trips/traveler-sources',
    { params: { q, page }, signal },
  );
  return data;
}

export async function previewTravelerSource(tripId: string, signal?: AbortSignal) {
  const { data } = await apiClient.get<TravelerCandidate[]>(
    `${travelerPath(tripId)}/reuse-preview`,
    { signal },
  );
  return data;
}

export async function reuseTripTravelers(
  tripId: string,
  travelers: ReviewedTraveler[],
  alreadyCounted: boolean,
) {
  const { data } = await apiClient.post<TravelerRosterDto>(`${travelerPath(tripId)}/reuse`, {
    travelers,
    alreadyCounted,
  });
  return data;
}

export async function refreshTravelerReviews(roster: DraftTraveler[]) {
  const sources = new Map<string, Promise<TravelerCandidate[] | undefined>>();
  let account: ReturnType<typeof listSavedTravelers> | undefined;
  async function allowMissing<T>(request: Promise<T>) {
    try {
      return await request;
    } catch (error) {
      const result = readApiError(error);
      if (result.kind === 'api' && (result.status === 404 || result.code === 'VALIDATION_ERROR'))
        return undefined;
      throw error;
    }
  }
  return Promise.all(
    roster.map(async (person) => {
      if (!person.reuse) return person;
      const { reference } = person.reuse;
      const sourceId = reference.sourceTripId;
      let details: TravelerDetails | undefined;
      if (sourceId) {
        if (!sources.has(sourceId))
          sources.set(sourceId, allowMissing(previewTravelerSource(sourceId)));
        const candidates = await sources.get(sourceId);
        details = candidates?.find(
          (candidate) => candidate.reference.travelerId === reference.travelerId,
        )?.details;
      } else {
        account ??= listSavedTravelers(0);
        const page = await account;
        details =
          page.self?.personKey === reference.travelerId
            ? page.self.details
            : (page.items.find(({ id }) => id === reference.travelerId)?.details ??
              (await allowMissing(getSavedTraveler(reference.travelerId)))?.details);
      }
      return details
        ? { ...person, ...details, reuse: { reference, details }, reuseUnavailable: false }
        : { ...person, reuseUnavailable: true };
    }),
  );
}
