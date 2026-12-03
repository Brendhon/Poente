import { apiClient } from '@/shared/api/http-client';
import type { ActivityType } from './activities-api';

export type TravelerVisibility = 'none' | 'count' | 'names';

export interface TripSharingSettings {
  includeCosts: boolean;
  travelerVisibility: TravelerVisibility;
}

export type TripSharingStatus = TripSharingSettings &
  ({ active: false } | { active: true; token: string });

export interface SharedItineraryItem {
  title: string;
  startDate: string;
  endDate: string;
  startTime?: string;
  endTime?: string;
  place?: { id: string; name: string; address: string | null };
  costAmount?: string;
}

export interface SharedItineraryExpense {
  title: string;
  category: ActivityType;
  costAmount: string;
  notes?: string | null;
}

export interface SharedItinerary {
  title: string;
  country: string;
  destinations: string[];
  startDate: string;
  endDate: string;
  days: {
    date: string;
    spans: SharedItineraryItem[];
    timed: SharedItineraryItem[];
    untimed: SharedItineraryItem[];
  }[];
  budget?: { currency: string; total: string; hasCosts?: boolean; averagePerTraveler?: string };
  travelers?: { count?: number; names?: string[] };
  expenses?: SharedItineraryExpense[];
}

const sharingPath = (tripId: string) => `/trips/${encodeURIComponent(tripId)}/sharing`;
const tokenHeader = 'X-Trip-Share-Token';

export async function getTripSharing(tripId: string, signal: AbortSignal) {
  const { data } = await apiClient.get<TripSharingStatus>(sharingPath(tripId), { signal });
  return data;
}

export async function getTripSharingPreview(
  tripId: string,
  settings: TripSharingSettings,
  signal: AbortSignal,
) {
  const { data } = await apiClient.get<SharedItinerary>(`${sharingPath(tripId)}/preview`, {
    params: settings,
    signal,
  });
  return data;
}

export async function enableTripSharing(
  tripId: string,
  settings: TripSharingSettings,
  expected?: Extract<TripSharingStatus, { active: true }>,
) {
  const { data } = await apiClient.put<TripSharingStatus>(
    sharingPath(tripId),
    expected
      ? {
          ...settings,
          expectedSettings: {
            includeCosts: expected.includeCosts,
            travelerVisibility: expected.travelerVisibility ?? 'none',
          },
        }
      : settings,
    { headers: expected ? { [tokenHeader]: expected.token } : undefined },
  );
  return data;
}

export async function revokeTripSharing(tripId: string, token: string) {
  await apiClient.delete(sharingPath(tripId), { headers: { [tokenHeader]: token } });
}

export async function getSharedItinerary(token: string, signal: AbortSignal) {
  const { data } = await apiClient.get<SharedItinerary>('/shared-itinerary', {
    headers: { [tokenHeader]: token },
    signal,
  });
  return data;
}
