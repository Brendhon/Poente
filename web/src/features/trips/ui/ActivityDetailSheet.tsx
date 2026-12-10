import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Loader2,
  Pencil,
  Sparkles,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { formatBudgetAmount } from '@/shared/format/budget-amount';
import { useActiveLocale } from '@/shared/i18n';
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
import { useActivityPlaceEnrichment } from '../hooks/useActivityPlaceEnrichment';
import { useActivityQuery, useDeleteActivityMutation } from '../hooks/useActivitiesQueries';
import { getCategoryMeta, getSubTypeLabel } from '../model/activity-categories';
import { formatActivityTimeRange } from '../model/itinerary-formatters';
import { formatTripDateRange } from '../model/trip-dates';
import {
  getActivityDeleteErrorMessage,
  getActivityLoadErrorMessage,
  isActivityMissingOrInvalidIdError,
} from '../model/trip-errors';
import { ActivityStatusBadge } from './ActivityStatus';
import { ActivityCategoryIcon } from './ActivityCategoryIcon';
import { DetailTile } from './DetailTile';
import { PlaceDetailsCard } from './PlaceDetailsCard';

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
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const [params] = useSearchParams();
  const isOpen = Boolean(activityId);
  const deleteMutation = useDeleteActivityMutation(tripId);
  const activityQuery = useActivityQuery(
    tripId,
    activityId ?? undefined,
    isOpen && !deleteMutation.isSuccess,
  );

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<{ cause: unknown } | null>(null);

  const activity = activityQuery.data ?? initialActivity;

  const { isEnrichingPlace, enrichFailed, retryEnrichment } = useActivityPlaceEnrichment(
    tripId,
    activity,
    isOpen,
  );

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
      setDeleteError({ cause: error });
    }
  }

  const category = activity ? getCategoryMeta(activity.type, locale) : null;
  const subTypeLabel = activity ? getSubTypeLabel(activity.type, activity.subType, locale) : null;
  const place = activity?.place ?? null;
  const isMissing = activityQuery.isError && isActivityMissingOrInvalidIdError(activityQuery.error);
  const cost =
    activity && activity.costAmount !== null && currency
      ? formatBudgetAmount(activity.costAmount, currency, locale)
      : null;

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
                  {activity ? activity.title : t('activity.details')}
                </Dialog.Title>

                <Dialog.Description className="text-xs text-text-secondary">
                  {activity
                    ? `${formatTripDateRange(activity.startDate, activity.endDate, locale)} · ${formatActivityTimeRange(activity.startTime, activity.endTime, locale)}`
                    : t('activity.detailsDescription')}
                </Dialog.Description>
              </div>

              <Dialog.Close asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t('activity.closeDetails')}
                  disabled={deleteMutation.isPending}
                  className="-mr-2 -mt-1 text-text-secondary hover:text-text-primary"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </Button>
              </Dialog.Close>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
              {!activity && activityQuery.isLoading ? (
                <div role="status" aria-label={t('activity.loadingDetails')} className="space-y-4">
                  <Skeleton className="h-20 w-full rounded-xl" />
                  <Skeleton className="h-36 w-full rounded-xl" />
                </div>
              ) : !activity && activityQuery.isError ? (
                <StateFeedback
                  variant={isMissing ? 'empty' : 'error'}
                  title={isMissing ? t('activity.notFound') : t('activity.loadError')}
                  description={getActivityLoadErrorMessage(activityQuery.error, t)}
                  actionLabel={isMissing ? t('action.close') : t('action.retry')}
                  onAction={() => {
                    if (isMissing) {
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
                      cost ? 'sm:grid-cols-3' : 'sm:grid-cols-2',
                    )}
                  >
                    <DetailTile icon={Calendar} label={t('activity.dates')}>
                      {formatTripDateRange(activity.startDate, activity.endDate, locale)}
                    </DetailTile>
                    <DetailTile icon={Clock} label={t('activity.time')}>
                      {formatActivityTimeRange(activity.startTime, activity.endTime, locale)}
                    </DetailTile>
                    {cost ? (
                      <DetailTile
                        icon={Wallet}
                        label={t('activity.estimatedCost')}
                        valueClassName="font-medium tabular-nums"
                      >
                        {cost}
                      </DetailTile>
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
                      <span>{t('place.loadingDetails')}</span>
                    </div>
                  ) : null}

                  {!place && enrichFailed ? (
                    <div
                      role="status"
                      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-border-subtle bg-bg-elevated/40 px-4 py-3 text-xs text-text-secondary"
                    >
                      <span className="flex min-w-0 flex-1 items-center gap-2.5">
                        <AlertTriangle
                          className="h-4 w-4 shrink-0 text-warning"
                          aria-hidden="true"
                        />
                        <span>{t('place.detailsError')}</span>
                      </span>
                      <Button type="button" variant="secondary" size="sm" onClick={retryEnrichment}>
                        {t('action.retryAlternative')}
                      </Button>
                    </div>
                  ) : null}

                  {place ? <PlaceDetailsCard place={place} /> : null}
                  {activity.notes ? (
                    <div className="space-y-1.5">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                        {t('activity.notes')}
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
                    {deleteError ? getActivityDeleteErrorMessage(deleteError.cause, t) : null}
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
                    {t('action.delete')}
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
                      <span>{t('action.askAtlas')}</span>
                    </Link>

                    <Link
                      to={ROUTES.activityEdit(tripId, activity.id)}
                      state={{ view: params.get('view'), day: params.get('day') }}
                      className={buttonVariants({ variant: 'primary' })}
                    >
                      <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{t('activity.edit')}</span>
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
        title={t('activity.confirmDelete')}
        description={
          activity
            ? t('activity.deleteDescription', { title: activity.title })
            : t('activity.deleteFallback')
        }
        confirmLabel={t('activity.delete')}
        cancelLabel={t('action.cancel')}
        variant="danger"
        isConfirming={deleteMutation.isPending}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </>
  );
}
