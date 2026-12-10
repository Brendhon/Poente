import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { ROUTES } from '@/shared/routes/routes';
import {
  buttonVariants,
  Card,
  CardContent,
  PageHeader,
  Skeleton,
  StateFeedback,
  UnsavedChangesDialog,
} from '@/shared/ui';
import {
  useTripQuery,
  useTripTravelerMutation,
  useTripTravelersQuery,
} from '../hooks/useTripsQueries';
import { PersistedTravelerRoster } from '../ui/PersistedTravelerRoster';

export function TripTravelersPage() {
  const { t } = useTranslation('trips');
  const { tripId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const trip = useTripQuery(tripId);
  const travelers = useTripTravelersQuery(tripId, Boolean(trip.data));
  const mutation = useTripTravelerMutation(tripId);
  const [isDirty, setIsDirty] = useState(false);
  const guard = useUnsavedChangesGuard({ isDirty });

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6">
      <title>
        {trip.data ? t('traveler.namedTitle', { name: trip.data.name }) : t('traveler.pageTitle')}
      </title>
      <PageHeader
        title={t('traveler.title')}
        description={trip.data?.name}
        back={{
          to: ROUTES.tripDetails(tripId, {
            view: searchParams.get('view') ?? undefined,
            day: searchParams.get('day') ?? undefined,
          }),
          label: t('action.backToItinerary'),
        }}
      />
      {trip.isLoading || travelers.isLoading ? (
        <div role="status" aria-label={t('traveler.loading')}>
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      ) : !trip.data || !travelers.data ? (
        <StateFeedback
          variant="error"
          title={t('traveler.loadError')}
          description={t('traveler.loadErrorHint')}
          actionLabel={t('action.retry')}
          onAction={() => void (trip.data ? travelers.refetch() : trip.refetch())}
        />
      ) : (
        <Card>
          <CardContent className="pt-5">
            <PersistedTravelerRoster
              tripId={tripId}
              travelers={travelers.data.items}
              manualCount={travelers.data.manualTravelerCount}
              disabled={mutation.isPending}
              onDraftChange={setIsDirty}
              countSettings={
                <Link
                  to={{
                    pathname: ROUTES.tripEdit(tripId),
                    search: searchParams.toString(),
                    hash: 'travelers-without-names',
                  }}
                  className={buttonVariants({ variant: 'ghost' })}
                >
                  {t('traveler.adjustCount')}
                </Link>
              }
              onSave={async (payload, id, alreadyCounted) => {
                await mutation.mutateAsync({ payload, id, alreadyCounted });
              }}
              onPick={async (people, alreadyCounted) => {
                await mutation.mutateAsync({
                  reuse: people.map(({ reference, details }) => ({ reference, details })),
                  alreadyCounted,
                });
              }}
              onRemove={async (id) => {
                await mutation.mutateAsync({ remove: id });
              }}
            />
          </CardContent>
        </Card>
      )}
      <UnsavedChangesDialog guard={guard} />
    </section>
  );
}
