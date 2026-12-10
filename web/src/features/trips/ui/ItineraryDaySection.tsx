import { useTranslation } from 'react-i18next';
import { AlertTriangle, Clock, Plus, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useActiveLocale } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import { Badge, buttonVariants, Card, CardContent, CardHeader, cn } from '@/shared/ui';
import type { ItineraryDayDto } from '../api/activities-api';
import type { SharedActivityMove } from '../model/activity-move-summary';
import {
  formatActivityTimeRange,
  formatDurationMinutes,
  formatItineraryDayHeading,
  getBannerDayRoleLabel,
  resolveConflictingTitles,
} from '../model/itinerary-formatters';
import { formatTripDateRange } from '../model/trip-dates';
import { ItineraryActivityCard } from './ItineraryActivityCard';
import { MoveActivitiesDialog } from './MoveActivitiesDialog';
import { ShareActivityMoveDialog } from './ShareActivityMoveDialog';

export interface ItineraryDaySectionProps {
  tripId: string;
  day: ItineraryDayDto;
  days: ItineraryDayDto[];
  currency: string;
  movedActivities?: SharedActivityMove[];
  onMoved: (date: string, moves: SharedActivityMove[]) => void;
  onSelectActivity: (activityId: string) => void;
}

export function ItineraryDaySection({
  tripId,
  day,
  days,
  currency,
  movedActivities,
  onMoved,
  onSelectActivity,
}: ItineraryDaySectionProps) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const { fullLabel } = formatItineraryDayHeading(day.date, locale);
  const isEmptyDay =
    day.banners.length === 0 && day.untimedItems.length === 0 && day.timedItems.length === 0;

  return (
    <section
      id={`day-${day.date}`}
      aria-labelledby={`day-heading-${day.date}`}
      className="@container min-w-0 scroll-mt-24"
    >
      <Card>
        <CardHeader className="gap-3 border-b border-border-subtle p-4 pb-4 sm:p-5 sm:pb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  id={`day-heading-${day.date}`}
                  tabIndex={-1}
                  className="scroll-mt-[calc(var(--itinerary-sticky-top,4rem)+var(--itinerary-day-offset,7rem))] font-display text-lg font-semibold text-text-primary md:text-xl"
                >
                  {t('itinerary.day', { day: day.dayNumber })}
                </h2>
                <span className="text-sm capitalize text-text-secondary">{fullLabel}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {day.dailyDurationMinutes > 0 ? (
                  <Badge variant="neutral" size="sm">
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      {t('itinerary.plannedDuration', {
                        duration: formatDurationMinutes(day.dailyDurationMinutes, locale),
                      })}
                    </span>
                  </Badge>
                ) : null}

                {day.hasTimeConflicts ? (
                  <Badge variant="warning" size="sm">
                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{t('itinerary.timeConflict')}</span>
                  </Badge>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <MoveActivitiesDialog
                key={day.date}
                tripId={tripId}
                day={day}
                days={days}
                onMoved={onMoved}
              />
              <Link
                to={ROUTES.tripDetails(tripId, {
                  view: 'agenda',
                  day: day.date,
                  atlas: true,
                  focusDate: day.date,
                })}
                className={buttonVariants({
                  variant: 'ghost',
                  size: 'sm',
                  className: 'shrink-0 text-accent-text',
                })}
              >
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('action.askAtlas')}</span>
              </Link>
              <Link
                to={ROUTES.activityNew(tripId, { date: day.date })}
                state={{ view: 'agenda', day: day.date }}
                className={buttonVariants({
                  variant: 'secondary',
                  size: 'sm',
                  className: 'shrink-0',
                })}
              >
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{t('itinerary.addOnDay')}</span>
              </Link>
            </div>
          </div>
          <div
            className={cn(
              'flex flex-wrap items-center gap-x-4 gap-y-2',
              !movedActivities?.length && 'sr-only',
            )}
          >
            <p role="status" className="text-sm text-text-secondary">
              {movedActivities?.length ? t('move.moved', { count: movedActivities.length }) : ''}
            </p>
            {movedActivities?.length ? (
              <ShareActivityMoveDialog tripId={tripId} moves={movedActivities} />
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-5 p-4 pt-4 sm:p-5 sm:pt-5">
          {isEmptyDay ? (
            <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-border-strong bg-bg-elevated/40 px-4 py-4 sm:flex-row sm:items-center">
              <p className="text-sm text-text-secondary">{t('itinerary.noActivities')}</p>
            </div>
          ) : null}

          {day.banners.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                {t('itinerary.accommodation')}
              </p>
              <div className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2">
                {day.banners.map((banner) => (
                  <ItineraryActivityCard
                    key={banner.id}
                    as="div"
                    activity={banner}
                    currency={currency}
                    onSelect={onSelectActivity}
                    meta={formatTripDateRange(banner.startDate, banner.endDate, locale)}
                    badges={
                      <Badge variant="accent" size="sm">
                        {getBannerDayRoleLabel(banner, day.date, locale)}
                      </Badge>
                    }
                    subtitle={
                      banner.startTime || banner.endTime ? (
                        <p className="text-xs text-text-secondary">
                          {formatActivityTimeRange(banner.startTime, banner.endTime, locale)}
                        </p>
                      ) : null
                    }
                  />
                ))}
              </div>
            </div>
          ) : null}

          {day.untimedItems.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                {t('itinerary.untimed')}
              </p>
              <div className="space-y-2">
                {day.untimedItems.map((item) => (
                  <ItineraryActivityCard
                    key={item.id}
                    as="div"
                    activity={item}
                    currency={currency}
                    onSelect={onSelectActivity}
                    meta={t('itinerary.allDay')}
                    showNotes
                  />
                ))}
              </div>
            </div>
          ) : null}

          {day.timedItems.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                {t('itinerary.schedule')}
              </p>
              <ol className="space-y-2.5">
                {day.timedItems.map((scheduled) => {
                  const { activity } = scheduled;
                  const conflictTitles = resolveConflictingTitles(
                    scheduled.conflictingActivityIds,
                    day.timedItems,
                  );

                  return (
                    <ItineraryActivityCard
                      key={activity.id}
                      as="li"
                      activity={activity}
                      currency={currency}
                      onSelect={onSelectActivity}
                      hasConflict={scheduled.hasTimeConflict}
                      showNotes
                      leading={
                        <div className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2 @lg:w-32 @lg:flex-col @lg:items-start">
                          <span className="text-sm font-semibold tabular-nums text-text-primary">
                            {formatActivityTimeRange(activity.startTime, activity.endTime, locale)}
                          </span>
                          {scheduled.durationMinutes > 0 ? (
                            <span className="text-xs text-text-secondary">
                              {formatDurationMinutes(scheduled.durationMinutes, locale)}
                            </span>
                          ) : null}
                        </div>
                      }
                      badges={
                        scheduled.hasTimeConflict ? (
                          <Badge variant="warning" size="sm">
                            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{t('itinerary.timeConflict')}</span>
                          </Badge>
                        ) : null
                      }
                      footer={
                        scheduled.hasTimeConflict && conflictTitles.length > 0 ? (
                          <p className="wrap-anywhere text-xs font-medium text-warning">
                            {t('itinerary.overlaps', { titles: conflictTitles.join(', ') })}
                          </p>
                        ) : null
                      }
                    />
                  );
                })}
              </ol>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </section>
  );
}
