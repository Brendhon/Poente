import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { buttonVariants, Card, CardContent, Skeleton, StateFeedback } from '@/shared/ui';
import type { ActivityMutationPayload } from '../api/activities-api';
import { useCreateActivityMutation } from '../hooks/useActivitiesQueries';
import { useTripQuery } from '../hooks/useTripsQueries';
import {
  getActivitySaveErrorMessage,
  getTripsLoadErrorMessage,
  isTripMissingOrInvalidIdError,
} from '../model/trip-errors';
import { ActivityForm, type ActivityFormSubmitHelpers } from '../ui/ActivityForm';

export function CreateActivityPage() {
  const { tripId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const { state } = useLocation();
  const context = { view: state?.view, day: state?.day };
  const navigate = useNavigate();

  const prefillDate = searchParams.get('date');
  const tripQuery = useTripQuery(tripId);
  const createMutation = useCreateActivityMutation(tripId);
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function handleSubmit(
    payload: ActivityMutationPayload,
    { allowNextNavigation }: ActivityFormSubmitHelpers,
  ) {
    setSubmitError(null);
    try {
      const created = await createMutation.mutateAsync(payload);
      allowNextNavigation();
      navigate(ROUTES.tripDetails(tripId, { ...context, activityId: created.id }));
    } catch (error) {
      setSubmitError(getActivitySaveErrorMessage(error));
    }
  }

  if (tripQuery.isLoading) {
    return (
      <section
        role="status"
        aria-label="Carregando formulário de atividade"
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6"
      >
        <title>Nova atividade · Poente</title>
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
        <title>Nova atividade · Poente</title>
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

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
      <title>{`Nova atividade · ${trip.name} · Poente`}</title>
      <div className="space-y-3">
        <Link
          to={ROUTES.tripDetails(trip.id, context)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas motion-reduce:transition-none"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Voltar ao roteiro</span>
        </Link>

        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary md:text-3xl">
            Nova atividade
          </h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Adicione uma hospedagem, deslocamento, refeição ou passeio em{' '}
            <span className="font-medium text-text-primary">{trip.name}</span>.
          </p>
        </div>
      </div>

      <Card>
        <CardContent>
          <ActivityForm
            mode="create"
            trip={trip}
            prefillDate={prefillDate}
            isSubmitting={createMutation.isPending}
            submitError={submitError}
            onSubmit={handleSubmit}
            onCancel={() => navigate(ROUTES.tripDetails(trip.id, context))}
          />
        </CardContent>
      </Card>
    </section>
  );
}
