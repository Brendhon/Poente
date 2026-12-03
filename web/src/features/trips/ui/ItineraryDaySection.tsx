import { AlertTriangle, Clock, MapPin, Plus, Sparkles, Wallet } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatBudgetAmount } from '@/shared/format/budget-amount';
import { ROUTES } from '@/shared/routes/routes';
import { Badge, buttonVariants, Card, CardContent, CardHeader, cn } from '@/shared/ui';
import type { ActivityDto, ItineraryDayDto } from '../api/activities-api';
import type { SharedActivityMove } from '../model/activity-move-summary';
import { getCategoryMeta, getSubTypeLabel } from '../model/activity-categories';
import {
  formatActivityTimeRange,
  formatDurationMinutes,
  formatItineraryDayHeading,
  getBannerDayRoleLabel,
  resolveConflictingTitles,
} from '../model/itinerary-formatters';
import { formatTripDateRange } from '../model/trip-dates';
import { ActivityCategoryIcon } from './ActivityCategoryIcon';
import { ActivityStatusBadge, ActivityStatusMenu } from './ActivityStatus';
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

function ActivityCostBadge({
  costAmount,
  currency,
}: {
  costAmount: string | null;
  currency: string;
}) {
  if (costAmount === null) {
    return null;
  }
  return (
    <Badge variant="neutral" size="sm" className="whitespace-nowrap tabular-nums">
      <Wallet className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>≈ {formatBudgetAmount(costAmount, currency)}</span>
    </Badge>
  );
}

function ActivityPlaceSummary({ activity }: { activity: ActivityDto }) {
  if (!activity.place) {
    return null;
  }
  const summary = activity.place.formattedAddress ?? activity.place.displayName;
  return (
    <p className="flex w-full min-w-0 max-w-full items-center gap-1.5 text-xs text-text-secondary">
      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{summary}</span>
    </p>
  );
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
  const { fullLabel } = formatItineraryDayHeading(day.date);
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
                  Dia {day.dayNumber}
                </h2>
                <span className="text-sm capitalize text-text-secondary">{fullLabel}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {day.dailyDurationMinutes > 0 ? (
                  <Badge variant="neutral" size="sm">
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{formatDurationMinutes(day.dailyDurationMinutes)} planejadas</span>
                  </Badge>
                ) : null}

                {day.hasTimeConflicts ? (
                  <Badge variant="warning" size="sm">
                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Conflito de horário</span>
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
                <span>Pedir ao Atlas</span>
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
                <span>Adicionar neste dia</span>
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
              {movedActivities?.length === 1
                ? 'Atividade movida.'
                : movedActivities?.length
                  ? `${movedActivities.length} atividades movidas.`
                  : ''}
            </p>
            {movedActivities?.length ? (
              <ShareActivityMoveDialog tripId={tripId} moves={movedActivities} />
            ) : null}
          </div>
        </CardHeader>

        <CardContent className="space-y-5 p-4 pt-4 sm:p-5 sm:pt-5">
          {isEmptyDay ? (
            <div className="flex flex-col items-start justify-between gap-3 rounded-xl border border-dashed border-border-strong bg-bg-elevated/40 px-4 py-4 sm:flex-row sm:items-center">
              <p className="text-sm text-text-secondary">
                Nenhuma atividade registrada para este dia ainda.
              </p>
            </div>
          ) : null}

          {day.banners.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Hospedagem e estadias multi-dia
              </p>
              <div className="grid grid-cols-1 gap-2.5 @xl:grid-cols-2">
                {day.banners.map((banner) => {
                  const category = getCategoryMeta(banner.type);
                  const roleLabel = getBannerDayRoleLabel(banner, day.date);
                  const subTypeLabel = getSubTypeLabel(banner.type, banner.subType);

                  return (
                    <div key={banner.id} className="relative min-w-0">
                      <button
                        type="button"
                        id={`activity-${banner.id}`}
                        onClick={() => onSelectActivity(banner.id)}
                        className={cn(
                          'flex min-h-11 w-full min-w-0 cursor-pointer flex-col gap-2 rounded-xl border border-border-subtle bg-bg-elevated/70 p-3 pr-12 text-left sm:p-3.5 sm:pr-14',
                          'transition-colors duration-150 hover:border-border-strong hover:bg-bg-elevated motion-reduce:transition-none',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface',
                        )}
                      >
                        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={category.badgeVariant} size="sm">
                              <ActivityCategoryIcon
                                type={banner.type}
                                className="h-3 w-3 shrink-0"
                              />
                              <span>{subTypeLabel ?? category.label}</span>
                            </Badge>
                            <ActivityStatusBadge status={banner.status} />
                            <Badge variant="accent" size="sm">
                              {roleLabel}
                            </Badge>
                            <ActivityCostBadge costAmount={banner.costAmount} currency={currency} />
                          </div>
                          <span className="text-xs text-text-secondary">
                            {formatTripDateRange(banner.startDate, banner.endDate)}
                          </span>
                        </div>

                        <h3 className="wrap-anywhere text-base font-medium text-text-primary">
                          {banner.title}
                        </h3>

                        {banner.startTime || banner.endTime ? (
                          <p className="text-xs text-text-secondary">
                            {formatActivityTimeRange(banner.startTime, banner.endTime)}
                          </p>
                        ) : null}

                        <ActivityPlaceSummary activity={banner} />
                      </button>
                      <ActivityStatusMenu activity={banner} />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {day.untimedItems.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Sem horário definido
              </p>
              <div className="space-y-2">
                {day.untimedItems.map((item) => {
                  const category = getCategoryMeta(item.type);
                  const subTypeLabel = getSubTypeLabel(item.type, item.subType);

                  return (
                    <div key={item.id} className="relative min-w-0">
                      <button
                        type="button"
                        id={`activity-${item.id}`}
                        onClick={() => onSelectActivity(item.id)}
                        className={cn(
                          'flex min-h-11 w-full min-w-0 cursor-pointer flex-col gap-1.5 rounded-xl border border-border-subtle bg-bg-elevated/50 p-3 pr-12 text-left sm:p-3.5 sm:pr-14',
                          'transition-colors duration-150 hover:border-border-strong hover:bg-bg-elevated motion-reduce:transition-none',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface',
                        )}
                      >
                        <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={category.badgeVariant} size="sm">
                              <ActivityCategoryIcon type={item.type} className="h-3 w-3 shrink-0" />
                              <span>{subTypeLabel ?? category.label}</span>
                            </Badge>
                            <ActivityStatusBadge status={item.status} />
                            <ActivityCostBadge costAmount={item.costAmount} currency={currency} />
                          </div>
                          <span className="text-xs text-text-secondary">Dia todo / livre</span>
                        </div>

                        <h3 className="wrap-anywhere text-base font-medium text-text-primary">
                          {item.title}
                        </h3>

                        <ActivityPlaceSummary activity={item} />

                        {item.notes ? (
                          <p className="line-clamp-2 wrap-anywhere text-xs leading-relaxed text-text-secondary">
                            {item.notes}
                          </p>
                        ) : null}
                      </button>
                      <ActivityStatusMenu activity={item} />
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {day.timedItems.length > 0 ? (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Cronograma do dia
              </p>
              <ol className="space-y-2.5">
                {day.timedItems.map((scheduled) => {
                  const { activity } = scheduled;
                  const category = getCategoryMeta(activity.type);
                  const subTypeLabel = getSubTypeLabel(activity.type, activity.subType);
                  const conflictTitles = resolveConflictingTitles(
                    scheduled.conflictingActivityIds,
                    day.timedItems,
                  );

                  return (
                    <li key={activity.id} className="relative min-w-0">
                      <button
                        type="button"
                        id={`activity-${activity.id}`}
                        onClick={() => onSelectActivity(activity.id)}
                        className={cn(
                          'flex min-h-11 w-full min-w-0 cursor-pointer flex-col gap-2 rounded-xl border p-3 pr-12 text-left sm:p-3.5 sm:pr-14 @lg:flex-row @lg:items-start @lg:gap-4',
                          'transition-colors duration-150 motion-reduce:transition-none',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface',
                          scheduled.hasTimeConflict
                            ? 'border-warning/50 bg-warning-soft/70 hover:border-warning/80'
                            : 'border-border-subtle bg-bg-elevated/60 hover:border-border-strong hover:bg-bg-elevated',
                        )}
                      >
                        <div className="flex w-full shrink-0 flex-wrap items-center justify-between gap-2 @lg:w-32 @lg:flex-col @lg:items-start">
                          <span className="text-sm font-semibold tabular-nums text-text-primary">
                            {formatActivityTimeRange(activity.startTime, activity.endTime)}
                          </span>
                          {scheduled.durationMinutes > 0 ? (
                            <span className="text-xs text-text-secondary">
                              {formatDurationMinutes(scheduled.durationMinutes)}
                            </span>
                          ) : null}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge variant={category.badgeVariant} size="sm">
                              <ActivityCategoryIcon
                                type={activity.type}
                                className="h-3 w-3 shrink-0"
                              />
                              <span>{subTypeLabel ?? category.label}</span>
                            </Badge>
                            <ActivityStatusBadge status={activity.status} />
                            <ActivityCostBadge
                              costAmount={activity.costAmount}
                              currency={currency}
                            />

                            {scheduled.hasTimeConflict ? (
                              <Badge variant="warning" size="sm">
                                <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>Conflito de horário</span>
                              </Badge>
                            ) : null}
                          </div>

                          <h3 className="wrap-anywhere text-base font-medium text-text-primary">
                            {activity.title}
                          </h3>

                          <ActivityPlaceSummary activity={activity} />

                          {activity.notes ? (
                            <p className="line-clamp-2 wrap-anywhere text-xs leading-relaxed text-text-secondary">
                              {activity.notes}
                            </p>
                          ) : null}

                          {scheduled.hasTimeConflict && conflictTitles.length > 0 ? (
                            <p className="wrap-anywhere text-xs font-medium text-warning">
                              Sobrepõe com: {conflictTitles.join(', ')}
                            </p>
                          ) : null}
                        </div>
                      </button>
                      <ActivityStatusMenu activity={activity} />
                    </li>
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
