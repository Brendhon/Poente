import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { Card, CardContent, PageHeader } from '@/shared/ui';
import type { CreateTripPayload } from '../api/trips-api';
import { useCreateTripMutation } from '../hooks/useTripsQueries';
import { getTripSaveErrorMessage } from '../model/trip-errors';
import { isTravelerReviewRecoverable } from '../model/trip-form-schema';
import { TripForm, type TripFormSubmitHelpers } from '../ui/TripForm';

export function CreateTripPage() {
  const { t } = useTranslation('trips');
  const navigate = useNavigate();
  const createMutation = useCreateTripMutation();
  const [submitError, setSubmitError] = useState<{ cause: unknown } | null>(null);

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
      if (isTravelerReviewRecoverable(error, payload)) throw error;
      setSubmitError({ cause: error });
    }
  }

  return (
    <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6">
      <title>{t('trip.newTitle')}</title>
      <PageHeader
        title={t('trip.new')}
        description={t('trip.createIntro')}
        back={{ to: ROUTES.home, label: t('action.backToMyTrips') }}
      />

      <Card>
        <CardContent>
          <TripForm
            mode="create"
            isSubmitting={createMutation.isPending}
            submitError={submitError ? getTripSaveErrorMessage(submitError.cause, t) : null}
            onSubmit={handleSubmit}
            onCancel={() => navigate(ROUTES.home)}
          />
        </CardContent>
      </Card>
    </section>
  );
}
