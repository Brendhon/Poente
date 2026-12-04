import type { ActivityDto, ItineraryDayDto } from '../api/activities-api';

export type DayActivityGroup = 'banners' | 'untimed' | 'timed';

type DayGroups = Pick<ItineraryDayDto, 'banners' | 'untimedItems' | 'timedItems'>;

/**
 * A day's activities with its groups in the given order. The order decides which entry a lookup
 * finds first and how a list reads, so each caller names it.
 */
export function dayActivities(day: DayGroups, order: readonly DayActivityGroup[]): ActivityDto[] {
  return order.flatMap((group) => {
    if (group === 'banners') return day.banners;
    if (group === 'untimed') return day.untimedItems;
    return day.timedItems.map(({ activity }) => activity);
  });
}
