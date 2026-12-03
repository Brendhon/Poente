import { readApiError } from '@/shared/api/error-reader';
import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { Card, CardContent } from '@/shared/ui';
import type { CreateTripPayload } from '../api/trips-api';
import { useCreateTripMutation } from '../hooks/useTripsQueries';
import { getTripSaveErrorMessage } from '../model/trip-errors';
import { TripForm, type TripFormSubmitHelpers } from '../ui/TripForm';

export function CreateTripPage() {
  const navigate = useNavigate();
  const createMutation = useCreateTripMutation();
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function handleSubmit(
    payload: CreateTripPayload,
    { allowNextNavigation }: TripFormSubmitHelpers,
  ) {
    setSubmitError(null);
    try {
      const created = await createMutation.mutateAsync(payload);
      allowNextNavigation();
      navigate(ROUTES.tripDetails(created.id));
    } catch (error) {
      const parsed = readApiError(error);
      if (
        parsed.kind === 'api' &&
        (parsed.code === 'TRAVELER_REVIEW_STALE' || parsed.status === 404) &&
        payload.travelers?.some((item) => 'reuse' in item)
      ) {
        throw error;
      }
      setSubmitError(getTripSaveErrorMessage(error));
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
      <title>Nova viagem · Poente</title>
      <div className="space-y-3">
        <Link
          to={ROUTES.home}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-text-secondary transition-colors hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas motion-reduce:transition-none"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Voltar às viagens</span>
        </Link>

        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-text-primary md:text-3xl">
            Nova viagem
          </h1>
          <p className="text-sm leading-relaxed text-text-secondary">
            Escolha o país e as datas para começar o roteiro.
          </p>
        </div>
      </div>

      <Card>
        <CardContent>
          <TripForm
            mode="create"
            isSubmitting={createMutation.isPending}
            submitError={submitError}
            onSubmit={handleSubmit}
            onCancel={() => navigate(ROUTES.home)}
          />
        </CardContent>
      </Card>
    </section>
  );
}
