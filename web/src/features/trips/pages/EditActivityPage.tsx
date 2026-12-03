import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { buttonVariants, Card, CardContent, Skeleton, StateFeedback } from '@/shared/ui';
import type { ActivityMutationPayload } from '../api/activities-api';
import { useActivityQuery, useUpdateActivityMutation } from '../hooks/useActivitiesQueries';
import { useTripQuery } from '../hooks/useTripsQueries';
import {
  getActivityLoadErrorMessage,
  getActivitySaveErrorMessage,
  getTripsLoadErrorMessage,
  isActivityMissingOrInvalidIdError,
  isTripMissingOrInvalidIdError,
} from '../model/trip-errors';
import { ActivityForm, type ActivityFormSubmitHelpers } from '../ui/ActivityForm';

export function EditActivityPage() {
  const { tripId = '', activityId = '' } = useParams();
  const { state } = useLocation();
  const context = { view: state?.view, day: state?.day };
  const navigate = useNavigate();

  const tripQuery = useTripQuery(tripId);
  const activityQuery = useActivityQuery(tripId, activityId, Boolean(tripQuery.data));
  const updateMutation = useUpdateActivityMutation(tripId, activityId);
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function handleSubmit(
    payload: ActivityMutationPayload,
    { allowNextNavigation }: ActivityFormSubmitHelpers,
  ) {
    setSubmitError(null);
    try {
      await updateMutation.mutateAsync(payload);
      allowNextNavigation();
      navigate(ROUTES.tripDetails(tripId, { ...context, activityId }));
    } catch (error) {
      setSubmitError(getActivitySaveErrorMessage(error));
    }
  }

  if (tripQuery.isLoading || (tripQuery.data && activityQuery.isLoading)) {
    return (
      <section
        role="status"
        aria-label="Carregando atividade para edição"
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6"
      >
        <title>Editar atividade · Poente</title>
        <Skeleton className="h-6 w-36" />
        <div className="space-y-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </section>
    );
  }

  if (tripQuery.isError || !tripQuery.data) {
    const isNotFound = isTripMissingOrInvalidIdError(tripQuery.error);

    return (
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center">
        <title>Editar atividade · Poente</title>
        {isNotFound ? (
          <StateFeedback
            variant="empty"
            title="Viagem não encontrada"
            description="Esta viagem não existe, foi removida ou não pertence à sua conta."
            action={
              <Link to={ROUTES.home} className={buttonVariants({ variant: 'primary' })}>
                Voltar às viagens
              </Link>
            }
          />
        ) : (
          <StateFeedback
            variant="error"
            title="Não foi possível carregar a viagem"
            description={getTripsLoadErrorMessage(tripQuery.error)}
            actionLabel="Tentar novamente"
            onAction={() => {
              void tripQuery.refetch();
            }}
          />
        )}
      </section>
    );
  }

  const trip = tripQuery.data;

  if (activityQuery.isError || !activityQuery.data) {
    const isNotFound = isActivityMissingOrInvalidIdError(activityQuery.error);

    return (
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center">
        <title>Editar atividade · Poente</title>
        {isNotFound ? (
          <StateFeedback
            variant="empty"
            title="Atividade não encontrada"
            description="Esta atividade não existe, foi removida ou não pertence a esta viagem."
            action={
              <Link
                to={ROUTES.tripDetails(trip.id, context)}
                className={buttonVariants({ variant: 'primary' })}
              >
                Voltar ao roteiro
              </Link>
            }
          />
        ) : (
          <StateFeedback
            variant="error"
            title="Não foi possível carregar a atividade"
            description={getActivityLoadErrorMessage(activityQuery.error)}
            actionLabel="Tentar novamente"
            onAction={() => {
              void activityQuery.refetch();
            }}
          />
        )}
      </section>
    );
  }

  const activity = activityQuery.data;

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
      <title>{`Editar ${activity.title} · Poente`}</title>
      <div className="space-y-3">
        <Link
          to={ROUTES.tripDetails(trip.id, { ...context, activityId: activity.id })}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas motion-reduce:transition-none"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Voltar ao roteiro</span>
        </Link>

        <div className="min-w-0 space-y-1">
          <h1 className="wrap-anywhere font-display text-2xl font-semibold tracking-tight text-text-primary md:text-3xl">
            Editar atividade
          </h1>
          <p className="wrap-anywhere text-sm leading-relaxed text-text-secondary">
            Ajuste datas, horários, notas ou troque a categoria e o local em{' '}
            <span className="font-medium text-text-primary">{trip.name}</span>.
          </p>
        </div>
      </div>

      <Card>
        <CardContent>
          <ActivityForm
            key={activity.id}
            mode="edit"
            trip={trip}
            initialActivity={activity}
            isSubmitting={updateMutation.isPending}
            submitError={submitError}
            onSubmit={handleSubmit}
            onCancel={() =>
              navigate(ROUTES.tripDetails(trip.id, { ...context, activityId: activity.id }))
            }
          />
        </CardContent>
      </Card>
    </section>
  );
}
