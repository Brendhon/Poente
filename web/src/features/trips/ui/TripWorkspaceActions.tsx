import { useTranslation } from 'react-i18next';
import { CalendarPlus, Plus, Share2, UsersRound } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { buttonVariants } from '@/shared/ui';
import type { ItineraryView } from '../model/trip-workspace';

export const TRIP_UTILITY_CHIP_CLASS =
  'inline-flex min-h-11 min-w-0 max-w-full cursor-pointer items-center gap-2 rounded-lg border border-border-subtle bg-bg-surface px-3 text-sm font-medium text-text-primary transition-colors duration-150 motion-reduce:transition-none hover:border-border-strong hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas';

interface TripWorkspaceActionsProps {
  tripId: string;
  itinerarySearch: string;
  view: ItineraryView;
  dayDate: string | undefined;
  travelerCount: number;
  travelerNames: string | undefined;
  budgetControl?: ReactNode;
}

export function TripWorkspaceActions({
  tripId,
  itinerarySearch,
  view,
  dayDate,
  travelerCount,
  travelerNames,
  budgetControl,
}: TripWorkspaceActionsProps) {
  const { t } = useTranslation('trips');
  return (
    <div className="flex min-w-0 flex-col gap-2.5 @2xl:flex-row @2xl:items-center @2xl:justify-between">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Link
          to={{ pathname: ROUTES.tripTravelers(tripId), search: itinerarySearch }}
          title={travelerNames || undefined}
          className={TRIP_UTILITY_CHIP_CLASS}
        >
          <UsersRound className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
          <span className="truncate">
            {travelerCount ? t('traveler.count', { count: travelerCount }) : t('traveler.title')}
          </span>
        </Link>
        {budgetControl}
        <Link
          to={{ pathname: ROUTES.tripCalendar(tripId), search: itinerarySearch }}
          className={TRIP_UTILITY_CHIP_CLASS}
        >
          <CalendarPlus className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
          <span className="truncate">{t('calendar.navigation')}</span>
        </Link>
        <Link
          to={{ pathname: ROUTES.tripSharing(tripId), search: itinerarySearch }}
          className={TRIP_UTILITY_CHIP_CLASS}
        >
          <Share2 className="size-4 shrink-0 text-text-secondary" aria-hidden="true" />
          <span className="truncate">{t('action.share')}</span>
        </Link>
      </div>
      <Link
        to={ROUTES.activityNew(tripId, { date: view === 'agenda' ? dayDate : undefined })}
        state={{ view, day: dayDate }}
        className={buttonVariants({
          variant: 'primary',
          className: 'w-full shrink-0 px-3.5 @2xl:w-auto',
        })}
      >
        <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t('activity.new')}</span>
      </Link>
    </div>
  );
}
