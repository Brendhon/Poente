import { getIntlLocale } from '@/shared/i18n/formatting';
import { getActiveLocale, i18next } from '@/shared/i18n/i18n';
import type { AppLocale } from '@/shared/i18n/locales';
import type { ActivityDto, ItineraryDayDto } from '../api/activities-api';
import { dayActivities } from './day-activities';
import {
  formatActivityTime,
  formatActivityTimeRange,
  formatItineraryDayHeading,
} from './itinerary-formatters';

export interface SharedActivityMove {
  title: string;
  sourceDate: string;
  destinationDate: string;
  startTime: string | null;
  endTime: string | null;
}

type MeetingActivity = Pick<
  ActivityDto,
  'title' | 'startDate' | 'endDate' | 'startTime' | 'endTime' | 'place'
>;

export function getMeetingPointGroups(days: ItineraryDayDto[], moves: SharedActivityMove[]) {
  const destinations = new Set(moves.map((move) => move.destinationDate));
  const seen = new Set<string>();
  const orderedDays = [
    ...days.filter((day) => destinations.has(day.date)),
    ...days.filter((day) => !destinations.has(day.date)),
  ];

  return orderedDays.flatMap((day) => {
    const activities = [
      ...dayActivities(day, ['timed', 'untimed']),
      ...day.banners.filter((activity) => activity.startDate === day.date),
    ].filter((activity) => {
      if (seen.has(activity.id)) return false;
      seen.add(activity.id);
      return true;
    });
    return activities.length ? [{ date: day.date, activities }] : [];
  });
}

function formatHours(start: string | null, end: string | null, locale: AppLocale) {
  return !start && end
    ? i18next.getFixedT(locale, 'trips')('time.until', { time: formatActivityTime(end, locale) })
    : formatActivityTimeRange(start, end, locale);
}

export function formatActivityMoveSummary(
  moves: SharedActivityMove[],
  meetingPoint?: MeetingActivity & { date: string },
  locale: AppLocale = getActiveLocale(),
) {
  const intlLocale = getIntlLocale(locale);
  const t = i18next.getFixedT(locale, 'trips');
  const lines: string[] = moves
    .slice()
    .sort(
      (a, b) =>
        a.sourceDate.localeCompare(b.sourceDate) ||
        a.destinationDate.localeCompare(b.destinationDate) ||
        (a.startTime ?? '24:00').localeCompare(b.startTime ?? '24:00') ||
        a.title.localeCompare(b.title, intlLocale),
    )
    .map(({ title, sourceDate, destinationDate, startTime, endTime }) => {
      const from = formatItineraryDayHeading(sourceDate, locale).fullLabel;
      const to = formatItineraryDayHeading(destinationDate, locale).fullLabel;
      return t('move.summaryItem', {
        title,
        from,
        to,
        time: formatHours(startTime, endTime, locale),
      });
    });

  if (meetingPoint) {
    const { title, date, startDate, endDate, startTime, endTime, place } = meetingPoint;
    const endTimeOnMeetingDay = startDate === endDate ? endTime : null;
    const details = [
      title,
      formatItineraryDayHeading(date, locale).fullLabel,
      startTime || endTimeOnMeetingDay ? formatHours(startTime, endTimeOnMeetingDay, locale) : null,
      place?.formattedAddress,
    ].filter(Boolean);
    lines.push('', t('move.summaryMeetingPoint', { details: details.join(' · ') }));
  }

  return [t('move.summaryTitle'), ...lines].join('\n');
}
