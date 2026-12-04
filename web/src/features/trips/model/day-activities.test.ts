import { describe, expect, it } from 'vitest';
import type { ActivityDto, ScheduledActivityDto } from '../api/activities-api';
import { dayActivities } from './day-activities';

const activity = (id: string) => ({ id }) as ActivityDto;
const scheduled = (id: string) =>
  ({
    activity: activity(id),
    durationMinutes: 60,
    hasTimeConflict: false,
    conflictingActivityIds: [],
  }) as ScheduledActivityDto;

const day = {
  banners: [activity('banner')],
  untimedItems: [activity('untimed')],
  timedItems: [scheduled('timed-1'), scheduled('timed-2')],
};

const ids = (items: ActivityDto[]) => items.map(({ id }) => id);

describe('dayActivities', () => {
  it('lists the groups in the order asked', () => {
    expect(ids(dayActivities(day, ['banners', 'untimed', 'timed']))).toEqual([
      'banner',
      'untimed',
      'timed-1',
      'timed-2',
    ]);
    expect(ids(dayActivities(day, ['timed', 'banners', 'untimed']))).toEqual([
      'timed-1',
      'timed-2',
      'banner',
      'untimed',
    ]);
  });

  it('leaves out the groups not asked for', () => {
    expect(ids(dayActivities(day, ['timed', 'untimed']))).toEqual([
      'timed-1',
      'timed-2',
      'untimed',
    ]);
  });
});
