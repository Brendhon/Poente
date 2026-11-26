import { ArrowLeft } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { Card, CardContent } from '@/shared/ui';
import type { TripMutationPayload } from '../api/trips-api';
import { useCreateTripMutation } from '../hooks/useTripsQueries';
import { getTripSaveErrorMessage } from '../model/trip-errors';
import { TripForm, type TripFormSubmitHelpers } from '../ui/TripForm';

export function CreateTripPage() {
  const navigate = useNavigate();
  const createMutation = useCreateTripMutation();
  const [submitError, setSubmitError] = useState<string | null>(null);

  async function handleSubmit(
    payload: TripMutationPayload,
    { allowNextNavigation }: TripFormSubmitHelpers,
  ) {
    setSubmitError(null);
    try {
      await createMutation.mutateAsync(payload);
      allowNextNavigation();
      navigate(ROUTES.home);
    } catch (error) {
      setSubmitError(getTripSaveErrorMessage(error));
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6">
      <div className="space-y-3">
        <Link
          to={ROUTES.home}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg text-sm font-medium text-[var(--color-text-secondary)] transition-colors hover:text-[var(--color-text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-accent-text)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--color-bg-canvas)] motion-reduce:transition-none"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Voltar às viagens</span>
        </Link>

        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[var(--color-text-primary)] md:text-3xl">
            Nova viagem
          </h1>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Defina o país, as datas e os destinos principais da sua próxima viagem.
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
