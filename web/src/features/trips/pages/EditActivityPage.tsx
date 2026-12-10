import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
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
  const { t } = useTranslation('trips');
  const { tripId = '', activityId = '' } = useParams();
  const { state } = useLocation();
  const context = { view: state?.view, day: state?.day };
  const navigate = useNavigate();

  const tripQuery = useTripQuery(tripId);
  const activityQuery = useActivityQuery(tripId, activityId, Boolean(tripQuery.data));
  const updateMutation = useUpdateActivityMutation(tripId, activityId);
  const [submitError, setSubmitError] = useState<{ cause: unknown } | null>(null);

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
      setSubmitError({ cause: error });
    }
  }

  if (tripQuery.isLoading || (tripQuery.data && activityQuery.isLoading)) {
    return (
      <section
        role="status"
        aria-label={t('activity.loadingEdit')}
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6"
      >
        <title>{t('activity.editTitle')}</title>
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
        <title>{t('activity.editTitle')}</title>
        {isNotFound ? (
          <StateFeedback
            variant="empty"
            title={t('trip.notFound')}
            description={t('trip.notFoundDescription')}
            action={
              <Link to={ROUTES.home} className={buttonVariants({ variant: 'primary' })}>
                {t('action.backToTrips')}
              </Link>
            }
          />
        ) : (
          <StateFeedback
            variant="error"
            title={t('trip.loadError')}
            description={getTripsLoadErrorMessage(tripQuery.error, t)}
            actionLabel={t('action.retry')}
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
        <title>{t('activity.editTitle')}</title>
        {isNotFound ? (
          <StateFeedback
            variant="empty"
            title={t('activity.notFound')}
            description={t('activity.notFoundDescription')}
            action={
              <Link
                to={ROUTES.tripDetails(trip.id, context)}
                className={buttonVariants({ variant: 'primary' })}
              >
                {t('action.backToItinerary')}
              </Link>
            }
          />
        ) : (
          <StateFeedback
            variant="error"
            title={t('activity.loadError')}
            description={getActivityLoadErrorMessage(activityQuery.error, t)}
            actionLabel={t('action.retry')}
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
      <title>{t('activity.namedEditTitle', { title: activity.title })}</title>
      <PageHeader
        title={t('activity.edit')}
        description={t('activity.editIntro', { name: trip.name })}
        back={{
          to: ROUTES.tripDetails(trip.id, { ...context, activityId: activity.id }),
          label: t('action.backToItinerary'),
        }}
      />

      <Card>
        <CardContent>
          <ActivityForm
            key={activity.id}
            mode="edit"
            trip={trip}
            initialActivity={activity}
            isSubmitting={updateMutation.isPending}
            submitError={submitError ? getActivitySaveErrorMessage(submitError.cause, t) : null}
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
