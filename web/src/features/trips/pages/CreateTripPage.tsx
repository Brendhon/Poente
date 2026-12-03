import { readApiError } from '@/shared/api/error-reader';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { Card, CardContent, PageHeader } from '@/shared/ui';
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
      <PageHeader
        title="Nova viagem"
        description="Escolha o país e as datas para começar o roteiro."
        back={{ to: ROUTES.home, label: 'Voltar às minhas viagens' }}
      />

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
