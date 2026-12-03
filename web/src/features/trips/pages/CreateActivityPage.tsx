import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import {
  buttonVariants,
  Card,
  CardContent,
  PageHeader,
  Skeleton,
  StateFeedback,
} from '@/shared/ui';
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
      <PageHeader
        title="Nova atividade"
        description={
          <>
            Adicione uma hospedagem, deslocamento, refeição ou passeio em{' '}
            <span className="font-medium text-text-primary">{trip.name}</span>.
          </>
        }
        back={{ to: ROUTES.tripDetails(trip.id, context), label: 'Voltar ao roteiro' }}
      />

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
