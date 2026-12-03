import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  Calendar,
  Clock,
  ExternalLink,
  Loader2,
  MapPin,
  Pencil,
  Phone,
  Sparkles,
  Star,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatBudgetAmount } from '@/shared/format/budget-amount';
import { ROUTES } from '@/shared/routes/routes';
import {
  Badge,
  Button,
  buttonVariants,
  cn,
  ConfirmDialog,
  Skeleton,
  StateFeedback,
} from '@/shared/ui';
import type { ActivityDto } from '../api/activities-api';
import {
  useActivityQuery,
  useDeleteActivityMutation,
  useEnrichActivityPlaceMutation,
} from '../hooks/useActivitiesQueries';
import { getCategoryMeta, getSubTypeLabel } from '../model/activity-categories';
import {
  formatActivityTimeRange,
  formatPlacePriceLevel,
  toSafeExternalHref,
  formatHistoricalHoursNote,
} from '../model/itinerary-formatters';
import { formatTripDateRange } from '../model/trip-dates';
import {
  getActivityDeleteErrorMessage,
  getActivityLoadErrorMessage,
  isActivityMissingOrInvalidIdError,
} from '../model/trip-errors';
import { ActivityStatusBadge } from './ActivityStatus';
import { ActivityCategoryIcon } from './ActivityCategoryIcon';
import { PlacePhotoCarousel } from './PlacePhotoCarousel';

export interface ActivityDetailSheetProps {
  tripId: string;
  activityId: string | null;
  initialActivity?: ActivityDto;
  currency?: string;
  conflictWarning?: string | null;
  onClose: () => void;
}

export function ActivityDetailSheet({
  tripId,
  activityId,
  initialActivity,
  currency,
  conflictWarning,
  onClose,
}: ActivityDetailSheetProps) {
  const [params] = useSearchParams();
  const isOpen = Boolean(activityId);
  const deleteMutation = useDeleteActivityMutation(tripId);
  const enrichMutation = useEnrichActivityPlaceMutation(tripId, activityId ?? '');
  const { mutate: enrichPlace, isPending: isEnrichingPlace } = enrichMutation;
  const attemptedEnrichRef = useRef<string | null>(null);
  const activityQuery = useActivityQuery(
    tripId,
    activityId ?? undefined,
    isOpen && !deleteMutation.isSuccess,
  );

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const activity = activityQuery.data ?? initialActivity;

  useEffect(() => {
    if (
      !isOpen ||
      !activity ||
      activity.place !== null ||
      !activity.canEnrichPlace ||
      isEnrichingPlace ||
      attemptedEnrichRef.current === activity.id
    ) {
      return;
    }
    attemptedEnrichRef.current = activity.id;
    enrichPlace();
  }, [activity, enrichPlace, isEnrichingPlace, isOpen]);

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && !deleteMutation.isPending) {
      deleteMutation.reset();
      setDeleteError(null);
      setIsDeleteDialogOpen(false);
      onClose();
    }
  }

  async function handleConfirmDelete() {
    if (!activityId) {
      return;
    }
    setDeleteError(null);
    try {
      await deleteMutation.mutateAsync(activityId);
      setIsDeleteDialogOpen(false);
      onClose();
    } catch (error) {
      setIsDeleteDialogOpen(false);
      setDeleteError(getActivityDeleteErrorMessage(error));
    }
  }

  const category = activity ? getCategoryMeta(activity.type) : null;
  const subTypeLabel = activity ? getSubTypeLabel(activity.type, activity.subType) : null;
  const place = activity?.place ?? null;
  const mapsHref = toSafeExternalHref(place?.googleMapsUri);
  const historicalHoursNote = formatHistoricalHoursNote(place?.openingHoursAsOf);
  const websiteHref = toSafeExternalHref(place?.websiteUri);
  const priceLabel = place ? formatPlacePriceLevel(place.priceLevel, place.priceRange) : null;

  return (
    <>
      <Dialog.Root open={isOpen} onOpenChange={handleOpenChange}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px]" />
          <Dialog.Content
            onCloseAutoFocus={(event) => {
              const day = params.get('day');
              const target =
                document.getElementById(`activity-${activityId}`) ??
                document.getElementById(`overview-${day}`) ??
                document.getElementById(`day-heading-${day}`);
              if (target) {
                event.preventDefault();
                target.focus();
              }
            }}
            className="fixed inset-x-0 bottom-0 z-30 flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-border-strong bg-bg-surface shadow-2xl focus:outline-none md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:max-w-lg md:rounded-l-2xl md:rounded-tr-none"
          >
            <div className="flex items-start justify-between gap-4 border-b border-border-subtle px-5 py-4">
              <div className="min-w-0 flex-1 space-y-1">
                {activity && category ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={category.badgeVariant} size="sm">
                      <ActivityCategoryIcon type={activity.type} className="h-3 w-3 shrink-0" />
                      <span>{category.label}</span>
                    </Badge>
                    <ActivityStatusBadge status={activity.status} />
                    {subTypeLabel ? (
                      <Badge variant="neutral" size="sm">
                        {subTypeLabel}
                      </Badge>
                    ) : null}
                  </div>
                ) : (
                  <Skeleton className="h-5 w-28" />
                )}

                <Dialog.Title className="wrap-anywhere font-display text-xl font-semibold text-text-primary">
                  {activity ? activity.title : 'Detalhes da atividade'}
                </Dialog.Title>

                <Dialog.Description className="text-xs text-text-secondary">
                  {activity
                    ? `${formatTripDateRange(activity.startDate, activity.endDate)} · ${formatActivityTimeRange(activity.startTime, activity.endTime)}`
                    : 'Consulte as informações completas da atividade e do local vinculado.'}
                </Dialog.Description>
              </div>

              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Fechar detalhes da atividade"
                  disabled={deleteMutation.isPending}
                  className="-mr-2 -mt-1 text-text-secondary hover:text-text-primary"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </Button>
              </Dialog.Close>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
              {!activity && activityQuery.isLoading ? (
                <div
                  role="status"
                  aria-label="Carregando detalhes da atividade"
                  className="space-y-4"
                >
                  <Skeleton className="h-20 w-full rounded-xl" />
                  <Skeleton className="h-36 w-full rounded-xl" />
                </div>
              ) : !activity && activityQuery.isError ? (
                <StateFeedback
                  variant={
                    isActivityMissingOrInvalidIdError(activityQuery.error) ? 'empty' : 'error'
                  }
                  title={
                    isActivityMissingOrInvalidIdError(activityQuery.error)
                      ? 'Atividade não encontrada'
                      : 'Não foi possível carregar a atividade'
                  }
                  description={getActivityLoadErrorMessage(activityQuery.error)}
                  actionLabel={
                    isActivityMissingOrInvalidIdError(activityQuery.error)
                      ? 'Fechar'
                      : 'Tentar novamente'
                  }
                  onAction={() => {
                    if (isActivityMissingOrInvalidIdError(activityQuery.error)) {
                      onClose();
                    } else {
                      void activityQuery.refetch();
                    }
                  }}
                />
              ) : activity ? (
                <>
                  {conflictWarning ? (
                    <div
                      role="status"
                      className="flex items-start gap-2.5 rounded-xl border border-warning/45 bg-warning-soft px-4 py-3 text-xs font-medium text-warning"
                    >
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="min-w-0 wrap-anywhere">{conflictWarning}</span>
                    </div>
                  ) : null}

                  <div
                    className={cn(
                      'grid grid-cols-1 gap-3 rounded-xl border border-border-subtle bg-bg-elevated/50 p-4',
                      activity.costAmount !== null && currency
                        ? 'sm:grid-cols-3'
                        : 'sm:grid-cols-2',
                    )}
                  >
                    <div className="flex items-start gap-2.5">
                      <Calendar
                        className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text-secondary">Datas</p>
                        <p className="text-sm text-text-primary">
                          {formatTripDateRange(activity.startDate, activity.endDate)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5">
                      <Clock
                        className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text-secondary">Horário</p>
                        <p className="text-sm text-text-primary">
                          {formatActivityTimeRange(activity.startTime, activity.endTime)}
                        </p>
                      </div>
                    </div>

                    {activity.costAmount !== null && currency ? (
                      <div className="flex items-start gap-2.5">
                        <Wallet
                          className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-text-secondary">Custo estimado</p>
                          <p className="text-sm font-medium tabular-nums text-text-primary">
                            {formatBudgetAmount(activity.costAmount, currency)}
                          </p>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {!place && isEnrichingPlace ? (
                    <div
                      role="status"
                      className="flex items-center gap-2.5 rounded-xl border border-border-subtle bg-bg-elevated/40 px-4 py-3 text-xs text-text-secondary"
                    >
                      <Loader2
                        className="h-4 w-4 shrink-0 animate-spin text-accent-text motion-reduce:animate-none"
                        aria-hidden="true"
                      />
                      <span>Buscando informações do local no Google Places…</span>
                    </div>
                  ) : null}

                  {place ? (
                    <div className="space-y-3 rounded-xl border border-border-subtle bg-bg-elevated/60 p-4">
                      <PlacePhotoCarousel
                        key={place.placeId}
                        placeId={place.placeId}
                        placeName={place.displayName}
                      />
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                            Local vinculado
                          </p>
                          <h3 className="wrap-anywhere text-base font-semibold text-text-primary">
                            {place.displayName}
                          </h3>
                        </div>

                        {place.rating !== null ? (
                          <Badge variant="accent" size="sm">
                            <Star className="h-3 w-3 shrink-0 fill-current" aria-hidden="true" />
                            <span>
                              {place.rating.toFixed(1)}
                              {place.userRatingCount !== null
                                ? ` (${place.userRatingCount.toLocaleString('pt-BR')})`
                                : ''}
                            </span>
                          </Badge>
                        ) : null}
                      </div>

                      {place.formattedAddress ? (
                        <p className="flex min-w-0 items-start gap-2 text-sm text-text-secondary">
                          <MapPin
                            className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
                            aria-hidden="true"
                          />
                          <span className="wrap-anywhere">{place.formattedAddress}</span>
                        </p>
                      ) : null}

                      {priceLabel ? (
                        <p className="text-xs text-text-secondary">
                          Faixa de preço: <span className="text-text-primary">{priceLabel}</span>
                        </p>
                      ) : null}

                      {place.internationalPhoneNumber ? (
                        <p className="flex items-center gap-2 text-xs text-text-secondary">
                          <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{place.internationalPhoneNumber}</span>
                        </p>
                      ) : null}

                      {place.weekdayDescriptions.length > 0 ? (
                        <div className="space-y-1 border-t border-border-subtle pt-3">
                          <p className="text-xs font-medium text-text-secondary">
                            Horário de funcionamento
                          </p>
                          {historicalHoursNote ? (
                            <p className="text-xs text-warning">{historicalHoursNote}</p>
                          ) : null}
                          <ul className="space-y-0.5 text-xs text-text-secondary">
                            {place.weekdayDescriptions.map((line) => (
                              <li key={line} className="wrap-anywhere">
                                {line}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}

                      {mapsHref || websiteHref ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {mapsHref ? (
                            <a
                              href={mapsHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
                            >
                              <span>Abrir no Google Maps</span>
                              <span className="sr-only"> (abre em nova aba)</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            </a>
                          ) : null}

                          {websiteHref ? (
                            <a
                              href={websiteHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                            >
                              <span>Site oficial</span>
                              <span className="sr-only"> (abre em nova aba)</span>
                              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            </a>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                  {activity.notes ? (
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                        Notas
                      </h3>
                      <p className="whitespace-pre-line wrap-anywhere rounded-xl border border-border-subtle bg-bg-elevated/40 p-4 text-sm leading-relaxed text-text-primary">
                        {activity.notes}
                      </p>
                    </div>
                  ) : null}
                </>
              ) : null}
            </div>

            {activity ? (
              <div className="space-y-3 border-t border-border-subtle px-5 py-4">
                {deleteError ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-danger/40 bg-danger-soft px-4 py-3 text-sm text-danger"
                  >
                    {deleteError}
                  </div>
                ) : null}

                <div className="flex flex-col-reverse gap-3 sm:flex-row sm:flex-wrap sm:justify-between">
                  <Button
                    type="button"
                    variant="danger"
                    isLoading={deleteMutation.isPending}
                    leftIcon={<Trash2 className="h-4 w-4" aria-hidden="true" />}
                    onClick={() => setIsDeleteDialogOpen(true)}
                  >
                    Excluir
                  </Button>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <Link
                      to={ROUTES.tripDetails(tripId, {
                        view: params.get('view') ?? undefined,
                        day: params.get('day') ?? undefined,
                        atlas: true,
                        focusActivity: activity.id,
                      })}
                      className={buttonVariants({ variant: 'secondary' })}
                    >
                      <Sparkles className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                      <span>Pedir ao Atlas</span>
                    </Link>

                    <Link
                      to={ROUTES.activityEdit(tripId, activity.id)}
                      state={{ view: params.get('view'), day: params.get('day') }}
                      className={buttonVariants({ variant: 'primary' })}
                    >
                      <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Editar atividade</span>
                    </Link>
                  </div>
                </div>
              </div>
            ) : null}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <ConfirmDialog
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        title="Excluir atividade?"
        description={
          activity
            ? `Tem certeza de que deseja excluir "${activity.title}" do roteiro?`
            : 'Tem certeza de que deseja excluir esta atividade?'
        }
        confirmLabel="Excluir atividade"
        cancelLabel="Cancelar"
        variant="danger"
        isConfirming={deleteMutation.isPending}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </>
  );
}
