import { apiClient } from '@/shared/api/http-client';
import type { MobilityAccessibility, TravelPace } from './profile-api';

export type TravelerAgeGroup = 'child' | 'teen' | 'adult' | 'older_adult';

export interface TravelerDetails {
  name: string;
  ageGroup: TravelerAgeGroup | null;
  notes: string | null;
  preferredPace?: TravelPace | null;
  mobilityAccessibility?: Exclude<MobilityAccessibility, 'none'> | null;
  travelInterests?: string[];
}

export interface TravelerReference {
  sourceTripId?: string | null;
  travelerId: string;
}

export interface ReviewedTraveler {
  reference: TravelerReference;
  details: TravelerDetails;
}

export interface TravelerCandidate extends ReviewedTraveler {
  personKey: string;
}

export interface SavedTraveler {
  id: string;
  details: TravelerDetails;
}

export interface SavedTravelerPage {
  items: SavedTraveler[];
  total: number;
  page: number;
  size: number;
  self: TravelerCandidate;
}

const path = '/profile/saved-travelers';
const itemPath = (id: string) => `${path}/${encodeURIComponent(id)}`;

export async function listSavedTravelers(page: number, signal?: AbortSignal) {
  const { data } = await apiClient.get<SavedTravelerPage>(path, { params: { page }, signal });
  return data;
}

export async function getSavedTraveler(id: string, signal?: AbortSignal) {
  const { data } = await apiClient.get<SavedTraveler>(itemPath(id), { signal });
  return data;
}

export async function saveTraveler(details: TravelerDetails, id?: string) {
  const { data } = id
    ? await apiClient.put<SavedTraveler>(itemPath(id), details)
    : await apiClient.post<SavedTraveler>(path, details);
  return data;
}

export async function removeSavedTraveler(id: string) {
  await apiClient.delete(itemPath(id));
}
