import { useTranslation } from 'react-i18next';
import { Settings } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { BackLink, buttonVariants } from '@/shared/ui';
import type { ItineraryDayDto } from '../api/activities-api';
import type { ItineraryView } from '../model/trip-workspace';
import { DayJumpNav } from './DayJumpNav';

interface TripWorkspaceHeaderProps {
  tripId: string;
  tripName: string;
  itinerarySearch: string;
  view: ItineraryView;
  days: readonly ItineraryDayDto[] | undefined;
  dayDate: string | undefined;
  onViewChange: (view: ItineraryView) => void;
  onDaySelect: (date: string) => void;
}

export function TripWorkspaceHeader({
  tripId,
  tripName,
  itinerarySearch,
  view,
  days,
  dayDate,
  onViewChange,
  onDaySelect,
}: TripWorkspaceHeaderProps) {
  const { t } = useTranslation('trips');
  return (
    <div className="sticky top-[var(--itinerary-sticky-top,calc(4rem+1px))] z-[5] flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border-subtle bg-bg-canvas py-1.5">
      <BackLink to={ROUTES.home} label={t('action.backToMyTrips')} className="-ml-2" />
      <h1
        title={tripName}
        className="line-clamp-2 min-w-0 flex-1 wrap-anywhere font-display text-lg leading-tight font-semibold sm:text-2xl"
      >
        {tripName}
      </h1>
      <Link
        to={{ pathname: ROUTES.tripEdit(tripId), search: itinerarySearch }}
        aria-label={t('settings.title')}
        title={t('settings.title')}
        className={buttonVariants({
          variant: 'ghost',
          size: 'icon',
          className: 'shrink-0 text-text-secondary hover:text-text-primary',
        })}
      >
        <Settings className="h-4 w-4" aria-hidden="true" />
      </Link>
      {days && (
        <div className="flex w-full flex-wrap items-center gap-1 @3xl:w-auto @3xl:flex-nowrap">
          <div role="group" aria-label={t('itinerary.viewMode')} className="flex shrink-0 gap-0.5">
            {(['overview', 'agenda'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={view === mode}
                onClick={() => onViewChange(mode)}
                className="min-h-11 rounded-lg px-2 text-sm font-medium text-text-secondary aria-pressed:bg-accent-soft aria-pressed:text-accent-text sm:px-3"
              >
                {mode === 'agenda' ? t('itinerary.agenda') : t('itinerary.overview')}
              </button>
            ))}
          </div>
          {view === 'agenda' && dayDate !== undefined && (
            <DayJumpNav presentation="menu" days={days} selected={dayDate} onSelect={onDaySelect} />
          )}
        </div>
      )}
    </div>
  );
}
