import { useTranslation } from 'react-i18next';
import { History, MapPin } from 'lucide-react';
import { Badge, Button, Skeleton, cn } from '@/shared/ui';
import type { ActivityPlaceDto } from '../api/activities-api';
import { usePreviousPlacesQuery } from '../hooks/useActivitiesQueries';

interface PreviousPlacesListProps {
  tripId: string;
  disabled?: boolean;
  onSelectPlace: (place: ActivityPlaceDto) => void;
}

/** Places from the traveler's other trips, same destination first; hidden when there are none. */
export function PreviousPlacesList({ tripId, disabled, onSelectPlace }: PreviousPlacesListProps) {
  const { t } = useTranslation('trips');
  const { data, isPending, isError, refetch, isFetching } = usePreviousPlacesQuery(tripId);
  const headingId = `previous-places-${tripId}`;

  if (isPending) {
    return (
      <div className="space-y-2" aria-busy="true" aria-label={t('place.previousLoading')}>
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-14 w-full rounded-xl" />
        <Skeleton className="h-14 w-full rounded-xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-bg-elevated/40 px-4 py-3 text-xs text-text-secondary"
      >
        <span>{t('place.previousLoadError')}</span>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          {t('action.retry')}
        </Button>
      </div>
    );
  }

  if (data.items.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2
        id={headingId}
        className="flex items-center gap-1.5 text-sm font-medium text-text-primary"
      >
        <History className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
        {t('place.previous')}
      </h2>
      <ul className="max-h-72 divide-y divide-border-subtle overflow-y-auto rounded-xl border border-border-subtle bg-bg-elevated/60">
        {data.items.map(({ place, tripName }) => (
          <li key={place.placeId}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => onSelectPlace(place)}
              className={cn(
                'flex min-h-11 w-full cursor-pointer items-start justify-between gap-3 px-4 py-3 text-left',
                'transition-colors duration-150 hover:bg-bg-elevated motion-reduce:transition-none',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-text',
                'disabled:cursor-not-allowed disabled:opacity-60',
              )}
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="wrap-break-word text-sm font-medium text-text-primary">
                  {place.displayName}
                </p>
                {place.formattedAddress ? (
                  <p className="flex items-start gap-1 text-xs text-text-secondary">
                    <MapPin className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="wrap-break-word">{place.formattedAddress}</span>
                  </p>
                ) : null}
                <Badge variant="neutral" size="sm">
                  {tripName}
                </Badge>
              </div>
              <span className="shrink-0 text-xs font-medium text-accent-text">
                {t('action.use')}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
