import { MapPin, Wallet } from 'lucide-react';
import type { ReactNode } from 'react';
import { formatBudgetAmount } from '@/shared/format/budget-amount';
import { useActiveLocale } from '@/shared/i18n';
import { Badge, cn } from '@/shared/ui';
import type { ActivityDto } from '../api/activities-api';
import { getCategoryMeta, getSubTypeLabel } from '../model/activity-categories';
import { ActivityCategoryIcon } from './ActivityCategoryIcon';
import { ActivityStatusBadge, ActivityStatusMenu } from './ActivityStatus';

export interface ItineraryActivityCardProps {
  activity: ActivityDto;
  currency: string;
  /** `li` keeps timed items inside the schedule's ordered list. */
  as: 'div' | 'li';
  onSelect: (activityId: string) => void;
  /** Right side of the badge row, such as the date range. */
  meta?: ReactNode;
  /** Badges after the cost badge, such as the stay role or a time conflict. */
  badges?: ReactNode;
  /** Column before the content that switches the card to a row layout in wide containers. */
  leading?: ReactNode;
  /** Line under the title. */
  subtitle?: ReactNode;
  showNotes?: boolean;
  /** Last line of the content, such as the overlapping activities. */
  footer?: ReactNode;
  hasConflict?: boolean;
}

function ActivityCostBadge({
  costAmount,
  currency,
}: {
  costAmount: string | null;
  currency: string;
}) {
  const locale = useActiveLocale();
  if (costAmount === null) {
    return null;
  }
  return (
    <Badge variant="neutral" size="sm" className="whitespace-nowrap tabular-nums">
      <Wallet className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>≈ {formatBudgetAmount(costAmount, currency, locale)}</span>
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

/** One itinerary card: an open-details button plus its sibling status menu. */
export function ItineraryActivityCard({
  activity,
  currency,
  as: Wrapper,
  onSelect,
  meta,
  badges,
  leading,
  subtitle,
  showNotes = false,
  footer,
  hasConflict = false,
}: ItineraryActivityCardProps) {
  const locale = useActiveLocale();
  const category = getCategoryMeta(activity.type, locale);
  const subTypeLabel = getSubTypeLabel(activity.type, activity.subType, locale);

  return (
    <Wrapper className="relative min-w-0">
      <button
        type="button"
        id={`activity-${activity.id}`}
        onClick={() => onSelect(activity.id)}
        className={cn(
          'flex min-h-11 w-full min-w-0 cursor-pointer flex-col gap-2 rounded-xl border p-3 pr-12 text-left sm:p-3.5 sm:pr-14',
          'transition-colors duration-150 motion-reduce:transition-none',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface',
          leading && '@lg:flex-row @lg:items-start @lg:gap-4',
          hasConflict
            ? 'border-warning/50 bg-warning-soft/70 hover:border-warning/80'
            : 'border-border-subtle bg-bg-elevated/60 hover:border-border-strong hover:bg-bg-elevated',
        )}
      >
        {leading}

        <div className="flex w-full min-w-0 flex-1 flex-col gap-2">
          <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={category.badgeVariant} size="sm">
                <ActivityCategoryIcon type={activity.type} className="h-3 w-3 shrink-0" />
                <span>{subTypeLabel ?? category.label}</span>
              </Badge>
              <ActivityStatusBadge status={activity.status} />
              <ActivityCostBadge costAmount={activity.costAmount} currency={currency} />
              {badges}
            </div>
            {meta ? <span className="text-xs text-text-secondary">{meta}</span> : null}
          </div>

          <h3 className="wrap-anywhere text-base font-medium text-text-primary">
            {activity.title}
          </h3>

          {subtitle}

          <ActivityPlaceSummary activity={activity} />

          {showNotes && activity.notes ? (
            <p className="line-clamp-2 wrap-anywhere text-xs leading-relaxed text-text-secondary">
              {activity.notes}
            </p>
          ) : null}

          {footer}
        </div>
      </button>
      <ActivityStatusMenu activity={activity} />
    </Wrapper>
  );
}
