import { apiClient } from '@/shared/api/http-client';

export type TripCalendarStatus =
  { active: false } | { active: true; timeZone: string; feedPath: string; generation: string };

const calendarPath = (tripId: string) => `/trips/${encodeURIComponent(tripId)}/calendar`;
const generationHeaders = (generation: string) => ({ 'X-Trip-Calendar-Generation': generation });

export async function getTripCalendar(tripId: string, signal: AbortSignal) {
  const { data } = await apiClient.get<TripCalendarStatus>(calendarPath(tripId), { signal });
  return data;
}

export async function configureTripCalendar(tripId: string, timeZone: string, generation: string) {
  const { data } = await apiClient.put<TripCalendarStatus>(
    calendarPath(tripId),
    { timeZone },
    {
      headers: generationHeaders(generation),
    },
  );
  return data;
}

export async function rotateTripCalendar(tripId: string, generation: string) {
  const { data } = await apiClient.post<TripCalendarStatus>(
    `${calendarPath(tripId)}/rotate`,
    undefined,
    {
      headers: generationHeaders(generation),
    },
  );
  return data;
}

export async function revokeTripCalendar(tripId: string, generation: string) {
  await apiClient.delete(calendarPath(tripId), { headers: generationHeaders(generation) });
}
