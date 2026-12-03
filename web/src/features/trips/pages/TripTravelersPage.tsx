import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { ROUTES } from '@/shared/routes/routes';
import {
  buttonVariants,
  Card,
  CardContent,
  Skeleton,
  StateFeedback,
  UnsavedChangesDialog,
} from '@/shared/ui';
import {
  useTripQuery,
  useTripTravelerMutation,
  useTripTravelersQuery,
} from '../hooks/useTripsQueries';
import { TravelerRoster } from '../ui/TravelerRoster';

export function TripTravelersPage() {
  const { tripId = '' } = useParams();
  const trip = useTripQuery(tripId);
  const travelers = useTripTravelersQuery(tripId, Boolean(trip.data));
  const mutation = useTripTravelerMutation(tripId);
  const [isDirty, setIsDirty] = useState(false);
  const guard = useUnsavedChangesGuard({ isDirty });

  return (
    <section className="mx-auto w-full max-w-3xl space-y-5">
      <title>{trip.data ? `Viajantes · ${trip.data.name} · Poente` : 'Viajantes · Poente'}</title>
      <Link to={ROUTES.tripDetails(tripId)} className={buttonVariants({ variant: 'ghost' })}>
        <ArrowLeft size={16} aria-hidden="true" /> Voltar ao roteiro
      </Link>
      <div>
        <h1 className="font-display text-2xl font-semibold md:text-3xl">Viajantes</h1>
        {trip.data && <p className="mt-1 text-sm text-text-secondary">{trip.data.name}</p>}
      </div>
      {trip.isLoading || travelers.isLoading ? (
        <div role="status" aria-label="Carregando viajantes">
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
      ) : !trip.data || !travelers.data ? (
        <StateFeedback
          variant="error"
          title="Não foi possível carregar os viajantes"
          description="Confira se a viagem está disponível e tente novamente."
          actionLabel="Tentar novamente"
          onAction={() => void (trip.data ? travelers.refetch() : trip.refetch())}
        />
      ) : (
        <Card>
          <CardContent className="pt-5">
            <TravelerRoster
              persisted
              tripId={tripId}
              travelers={travelers.data.items}
              manualCount={travelers.data.manualTravelerCount}
              disabled={mutation.isPending}
              onDraftChange={setIsDirty}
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
