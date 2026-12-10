import type { TFunction } from 'i18next';
import type { ActivityDto, TripItineraryDto } from '../api/activities-api';
import type { TravelerRosterDto } from '../api/trips-api';
import { dayActivities } from './day-activities';
import { resolveConflictingTitles } from './itinerary-formatters';

export type ItineraryView = 'overview' | 'agenda';

const isItineraryView = (value: string | null): value is ItineraryView =>
  value === 'overview' || value === 'agenda';

/** Named plus unnamed travelers, and the first three names for the trip header. */
export function rosterSummary(roster: TravelerRosterDto | undefined) {
  return {
    travelerCount: roster ? roster.items.length + (roster.manualTravelerCount ?? 0) : 0,
    travelerNames: roster?.items
      .slice(0, 3)
      .map((traveler) => traveler.name)
      .join(', '),
  };
}

export function itineraryHasCosts(itinerary: TripItineraryDto | undefined): boolean {
  return Boolean(
    itinerary?.expenses?.length ||
    itinerary?.days.some((day) =>
      dayActivities(day, ['banners', 'untimed', 'timed']).some(
        (activity) => activity.costAmount != null,
      ),
    ),
  );
}

/**
 * The selected activity and one warning line per day where its time conflicts. A timed entry
 * wins over a banner or untimed one with the same id.
 */
export function selectedActivityContext(
  itinerary: TripItineraryDto | undefined,
  selectedActivityId: string | null,
  t: TFunction<'trips'>,
): { activity: ActivityDto | undefined; conflictWarning: string | null } {
  if (!selectedActivityId || !itinerary) {
    return { activity: undefined, conflictWarning: null };
  }

  let foundActivity: ActivityDto | undefined;
  const conflictMessages: string[] = [];

  for (const day of itinerary.days) {
    if (!foundActivity) {
      foundActivity =
        day.banners.find((item) => item.id === selectedActivityId) ??
        day.untimedItems.find((item) => item.id === selectedActivityId);
    }

    const scheduled = day.timedItems.find((item) => item.activity.id === selectedActivityId);
    if (scheduled) {
      foundActivity = scheduled.activity;
      if (scheduled.hasTimeConflict) {
        const conflictingTitles = resolveConflictingTitles(
          scheduled.conflictingActivityIds,
          day.timedItems,
        );
        if (conflictingTitles.length > 0) {
          conflictMessages.push(
            t('itinerary.dayConflictWith', {
              day: day.dayNumber,
              titles: conflictingTitles.join(', '),
            }),
          );
        } else {
          conflictMessages.push(t('itinerary.dayConflict', { day: day.dayNumber }));
        }
      }
    }
  }

  return {
    activity: foundActivity,
    conflictWarning: conflictMessages.length > 0 ? conflictMessages.join(' ') : null,
  };
}

/**
 * The view from the URL, else the saved preference, else the agenda when the trip is under way
 * or the screen is narrow, and the overview otherwise.
 */
export function resolveItineraryView(
  requested: string | null,
  saved: string | null,
  { hasToday, isDesktop }: { hasToday: boolean; isDesktop: boolean },
): ItineraryView {
  if (isItineraryView(requested)) return requested;
  if (isItineraryView(saved)) return saved;
  return hasToday || !isDesktop ? 'agenda' : 'overview';
}
