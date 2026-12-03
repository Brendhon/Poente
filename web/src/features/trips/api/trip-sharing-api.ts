import { apiClient } from '@/shared/api/http-client';
import type { ActivityType } from './activities-api';

export type TripSharingStatus =
  { active: false; includeCosts: false } | { active: true; token: string; includeCosts: boolean };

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
  budget?: { currency: string; total: string };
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
  includeCosts: boolean,
  signal: AbortSignal,
) {
  const { data } = await apiClient.get<SharedItinerary>(`${sharingPath(tripId)}/preview`, {
    params: { includeCosts },
    signal,
  });
  return data;
}

export async function enableTripSharing(
  tripId: string,
  includeCosts: boolean,
  expectedToken?: string,
) {
  const { data } = await apiClient.put<TripSharingStatus>(
    sharingPath(tripId),
    { includeCosts },
    {
      headers: expectedToken ? { [tokenHeader]: expectedToken } : undefined,
    },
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
