import { apiClient } from '@/shared/api/http-client';
import type { TripExpenseDto } from './trip-expenses-api';

export type ActivityType = 'accommodation' | 'transportation' | 'food' | 'leisure' | 'other';

export const ACTIVITY_STATUSES = ['idea', 'quoted', 'chosen', 'booked'] as const;
export type ActivityStatus = (typeof ACTIVITY_STATUSES)[number];

export interface PlaceMoneyDto {
  currencyCode: string;
  amount: number;
}

export interface PlacePriceRangeDto {
  startPrice: PlaceMoneyDto | null;
  endPrice: PlaceMoneyDto | null;
}

export interface ActivityPlaceDto {
  placeId: string;
  displayName: string;
  formattedAddress: string | null;
  latitude: number | null;
  longitude: number | null;
  primaryType: string | null;
  types: string[];
  rating: number | null;
  userRatingCount: number | null;
  weekdayDescriptions: string[];
  priceLevel: string | null;
  priceRange: PlacePriceRangeDto | null;
  websiteUri: string | null;
  internationalPhoneNumber: string | null;
  googleMapsUri: string | null;
  /** Day the opening hours were looked up when they came from an earlier trip; absent when current. */
  openingHoursAsOf?: string | null;
}

/** How closely the earlier trip's destination matches the current trip. */
export type PreviousPlaceMatch = 'DESTINATION' | 'COUNTRY' | 'OTHER';

export interface PreviousPlaceDto {
  place: ActivityPlaceDto;
  tripName: string;
  match: PreviousPlaceMatch;
}

export interface PreviousPlacesDto {
  items: PreviousPlaceDto[];
}

export interface ActivityDto {
  id: string;
  tripId: string;
  type: ActivityType;
  subType: string | null;
  title: string;
  place: ActivityPlaceDto | null;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  notes: string | null;
  status: ActivityStatus;
  createdAt: string;
  updatedAt: string;
  costAmount: string | null;
  canEnrichPlace?: boolean;
}

export interface ActivityMutationPayload {
  cost?: { amount: string | null; currency: string };
  status?: ActivityStatus;
  type: ActivityType;
  subType: string | null;
  title: string;
  place: ActivityPlaceDto | null;
  startDate: string;
  endDate: string;
  startTime: string | null;
  endTime: string | null;
  notes: string | null;
}

export interface ScheduledActivityDto {
  activity: ActivityDto;
  durationMinutes: number;
  hasTimeConflict: boolean;
  conflictingActivityIds: string[];
}

export interface ItineraryDayDto {
  dayNumber: number;
  date: string;
  dailyDurationMinutes: number;
  hasTimeConflicts: boolean;
  banners: ActivityDto[];
  untimedItems: ActivityDto[];
  timedItems: ScheduledActivityDto[];
}

export interface TripItineraryDto {
  tripId: string;
  startDate: string;
  endDate: string;
  days: ItineraryDayDto[];
  budget: { currency: string; total: string; averagePerTraveler: string };
  expenses?: TripExpenseDto[];
}

export async function getTripItinerary(
  tripId: string,
  signal?: AbortSignal,
): Promise<TripItineraryDto> {
  const { data } = await apiClient.get<TripItineraryDto>(
    `/trips/${encodeURIComponent(tripId)}/itinerary`,
    { signal },
  );
  return data;
}

export async function getPreviousPlaces(
  tripId: string,
  signal?: AbortSignal,
): Promise<PreviousPlacesDto> {
  const { data } = await apiClient.get<PreviousPlacesDto>(
    `/trips/${encodeURIComponent(tripId)}/previous-places`,
    { signal },
  );
  return data;
}

export async function getActivity(
  tripId: string,
  activityId: string,
  signal?: AbortSignal,
): Promise<ActivityDto> {
  const { data } = await apiClient.get<ActivityDto>(
    `/trips/${encodeURIComponent(tripId)}/activities/${encodeURIComponent(activityId)}`,
    { signal },
  );
  return data;
}

export async function createActivity(
  tripId: string,
  payload: ActivityMutationPayload,
): Promise<ActivityDto> {
  const { data } = await apiClient.post<ActivityDto>(
    `/trips/${encodeURIComponent(tripId)}/activities`,
    payload,
  );
  return data;
}

export async function updateActivity(
  tripId: string,
  activityId: string,
  payload: ActivityMutationPayload,
): Promise<ActivityDto> {
  const { data } = await apiClient.put<ActivityDto>(
    `/trips/${encodeURIComponent(tripId)}/activities/${encodeURIComponent(activityId)}`,
    payload,
  );
  return data;
}

export async function updateActivityStatus(
  tripId: string,
  activityId: string,
  status: ActivityStatus,
): Promise<ActivityDto> {
  const { data } = await apiClient.patch<ActivityDto>(
    `/trips/${encodeURIComponent(tripId)}/activities/${encodeURIComponent(activityId)}/status`,
    { status },
  );
  return data;
}

export async function enrichActivityPlace(
  tripId: string,
  activityId: string,
): Promise<ActivityDto> {
  const { data } = await apiClient.post<ActivityDto>(
    `/trips/${encodeURIComponent(tripId)}/activities/${encodeURIComponent(activityId)}/enrich-place`,
  );
  return data;
}

export async function deleteActivity(tripId: string, activityId: string): Promise<void> {
  await apiClient.delete(
    `/trips/${encodeURIComponent(tripId)}/activities/${encodeURIComponent(activityId)}`,
  );
}

export interface ActivityMoveSelection {
  sourceDate: string;
  destinationDate: string;
  activityIds: string[];
}

export interface ActivityMovePreview {
  previewToken: string;
  destinationDay: ItineraryDayDto;
}

export interface ConfirmActivityMove extends ActivityMoveSelection {
  previewToken: string;
  acceptOverlaps: boolean;
}

export async function previewActivityMove(
  tripId: string,
  selection: ActivityMoveSelection,
  signal?: AbortSignal,
): Promise<ActivityMovePreview> {
  const { data } = await apiClient.post<ActivityMovePreview>(
    `/trips/${encodeURIComponent(tripId)}/activities/move/preview`,
    selection,
    { signal },
  );
  return data;
}

export async function moveActivities(
  tripId: string,
  confirmation: ConfirmActivityMove,
): Promise<ActivityDto[]> {
  const { data } = await apiClient.post<ActivityDto[]>(
    `/trips/${encodeURIComponent(tripId)}/activities/move`,
    confirmation,
  );
  return data;
}
