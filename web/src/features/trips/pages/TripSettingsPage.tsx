import { Trash2, UsersRound } from 'lucide-react';
import { useCallback, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useActiveLocale } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import {
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChoiceMenu,
  ConfirmDialog,
  PageHeader,
  SectionNav,
  Skeleton,
  StateFeedback,
} from '@/shared/ui';
import type { TripMutationPayload } from '../api/trips-api';
import {
  useDeleteTripMutation,
  useTripQuery,
  useUpdateTripMutation,
} from '../hooks/useTripsQueries';
import { formatTripDateRange } from '../model/trip-dates';
import {
  getTripDeleteErrorMessage,
  getTripSaveErrorMessage,
  getTripsLoadErrorMessage,
  isTripDatesConflictError,
  isTripMissingOrInvalidIdError,
} from '../model/trip-errors';
import { toTripFormValues } from '../model/trip-form-schema';
import {
  TRIP_FORM_SECTIONS,
  TripForm,
  type TripFormSection,
  type TripFormSubmitHelpers,
} from '../ui/TripForm';
import { TripStatusBadge } from '../ui/TripStatusBadge';

const SETTINGS_SECTIONS = [
  ...TRIP_FORM_SECTIONS,
  { value: 'delete', label: 'Excluir viagem' },
] as const;

type SettingsSection = TripFormSection | 'delete';

export function TripSettingsPage() {
  const locale = useActiveLocale();
  const { tripId = '' } = useParams();
  const navigate = useNavigate();
  const { hash, search } = useLocation();
  const adjustingCount = hash === '#travelers-without-names';
  const params = new URLSearchParams(search);
  const itineraryContext = new URLSearchParams(
    [...params].filter(([key]) => key === 'view' || key === 'day'),
  ).toString();
  const [section, setSection] = useState<SettingsSection>(adjustingCount ? 'travelers' : 'basics');
  const backTo = adjustingCount
    ? { pathname: ROUTES.tripTravelers(tripId), search }
    : ROUTES.tripDetails(tripId, {
        view: params.get('view') ?? undefined,
        day: params.get('day') ?? undefined,
      });

  const deleteMutation = useDeleteTripMutation(tripId);
  const tripQuery = useTripQuery(tripId, !deleteMutation.isSuccess);
  const updateMutation = useUpdateTripMutation(tripId);

  const deleteBypassRef = useRef(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [hasDateConflictError, setHasDateConflictError] = useState(false);
  const [conflictRetry, setConflictRetry] = useState<{
    payload: TripMutationPayload;
    helpers: TripFormSubmitHelpers;
  } | null>(null);
  const [submitSuccessMessage, setSubmitSuccessMessage] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);

  const handleFormEdit = useCallback(() => {
    setConflictRetry(null);
    setHasDateConflictError(false);
  }, []);

  async function handleUpdate(payload: TripMutationPayload, helpers: TripFormSubmitHelpers) {
    setSubmitError(null);
    setHasDateConflictError(false);
    setConflictRetry(null);
    setSubmitSuccessMessage(null);
    try {
      const updated = await updateMutation.mutateAsync(payload);
      helpers.resetWithValues(toTripFormValues(updated));
      setSubmitSuccessMessage('Alterações salvas com sucesso.');
    } catch (error) {
      const isDateConflict = isTripDatesConflictError(error);
      setHasDateConflictError(isDateConflict);
      if (
        isDateConflict &&
        !payload.shiftActivities &&
        tripQuery.data &&
        payload.startDate !== tripQuery.data.startDate
      ) {
        setConflictRetry({ payload, helpers });
      }
      setSubmitError(getTripSaveErrorMessage(error));
    }
  }

  async function handleConfirmDelete() {
    setDeleteError(null);
    try {
      await deleteMutation.mutateAsync();
      deleteBypassRef.current = true;
      setIsDeleteDialogOpen(false);
      navigate(ROUTES.home, { replace: true });
    } catch (error) {
      setIsDeleteDialogOpen(false);
      setDeleteError(getTripDeleteErrorMessage(error));
    }
  }

  if (tripQuery.isLoading) {
    return (
      <section
        role="status"
        aria-label="Carregando configurações da viagem"
        className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6"
      >
        <title>Configurações da viagem · Poente</title>
        <Skeleton className="h-6 w-36" />
        <div className="space-y-2">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-4 w-48" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </section>
    );
  }

  if (tripQuery.isError || !tripQuery.data) {
    const isNotFound = isTripMissingOrInvalidIdError(tripQuery.error);

    return (
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center">
        <title>Configurações da viagem · Poente</title>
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
      <title>{`Configurações · ${trip.name} · Poente`}</title>
      <PageHeader
        title={trip.name}
        description={`${trip.country.name} · ${formatTripDateRange(trip.startDate, trip.endDate, locale)}`}
        back={{ to: backTo, label: adjustingCount ? 'Voltar aos viajantes' : 'Voltar ao roteiro' }}
        actions={
          <>
            <TripStatusBadge status={trip.status} size="md" />
            <Link
              to={{ pathname: ROUTES.tripTravelers(trip.id), search: itineraryContext }}
              className={buttonVariants({ variant: 'secondary' })}
            >
              <UsersRound className="h-4 w-4" aria-hidden="true" /> Viajantes
            </Link>
          </>
        }
      />

      <nav
        aria-label="Seção das configurações"
        className="sticky top-[calc(4rem+1px)] z-[5] bg-bg-canvas py-1 lg:hidden"
      >
        <ChoiceMenu
          label="Seção das configurações"
          options={SETTINGS_SECTIONS}
          value={section}
          onChange={(value) => {
            const selected = SETTINGS_SECTIONS.find((option) => option.value === value);
            if (selected) setSection(selected.value);
          }}
        />
      </nav>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <SectionNav
          label="Seções das configurações"
          options={SETTINGS_SECTIONS}
          value={section}
          onChange={setSection}
          className="hidden lg:sticky lg:top-20 lg:block"
        />
        <div className="min-w-0 space-y-6">
          <div hidden={section === 'delete'} className="space-y-4">
            {hasDateConflictError ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning-soft px-4 py-3 text-xs text-warning">
                <span>
                  {conflictRetry
                    ? 'Você pode deslocar todas as atividades para o novo início ou ajustá-las no roteiro.'
                    : 'Você pode ajustar ou remover as atividades fora do período no roteiro.'}
                </span>
                <div className="flex flex-wrap items-center gap-3">
                  {conflictRetry ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      isLoading={updateMutation.isPending}
                      onClick={() => {
                        void handleUpdate(
                          { ...conflictRetry.payload, shiftActivities: true },
                          conflictRetry.helpers,
                        );
                      }}
                    >
                      Salvar deslocando atividades
                    </Button>
                  ) : null}
                  <Link
                    to={ROUTES.tripDetails(trip.id)}
                    className="rounded font-semibold underline underline-offset-2 hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-surface"
                  >
                    Ir para o roteiro ajustar atividades
                  </Link>
                </div>
              </div>
            ) : null}

            <TripForm
              key={trip.id}
              mode="edit"
              initialTrip={trip}
              isSubmitting={updateMutation.isPending}
              submitError={submitError}
              submitSuccessMessage={submitSuccessMessage}
              onSubmit={handleUpdate}
              onCancel={() => navigate(backTo)}
              focusTravelerCount={adjustingCount}
              externalBypassRef={deleteBypassRef}
              section={section === 'delete' ? undefined : section}
              onSectionChange={setSection}
              onFormEdit={handleFormEdit}
            />
          </div>

          {section === 'delete' ? (
            <Card className="border-danger/35">
              <CardHeader>
                <CardTitle as="h2" className="font-display text-lg font-semibold text-danger">
                  Excluir viagem
                </CardTitle>
                <CardDescription>
                  Esta ação remove permanentemente a viagem e não pode ser desfeita.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {deleteError ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
                  >
                    {deleteError}
                  </div>
                ) : null}

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="danger"
                    disabled={updateMutation.isPending}
                    isLoading={deleteMutation.isPending}
                    leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setIsDeleteDialogOpen(true)}
                  >
                    Excluir viagem
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        title="Excluir viagem?"
        description={`Tem certeza de que deseja excluir "${trip.name}"? Esta ação é permanente e não poderá ser desfeita.`}
        confirmLabel="Excluir viagem"
        cancelLabel="Cancelar"
        variant="danger"
        isConfirming={deleteMutation.isPending}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </section>
  );
}
