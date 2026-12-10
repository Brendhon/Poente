import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft } from 'lucide-react';
import { useRef, useState } from 'react';
import { readApiError } from '@/shared/api/error-reader';
import { useActiveLocale } from '@/shared/i18n';
import { Button, Field, FormActions, Select } from '@/shared/ui';
import type { ItineraryDayDto } from '../api/activities-api';
import { tripKeys } from '../hooks/trip-query-keys';
import { useActivityMovePreview, useMoveActivitiesMutation } from '../hooks/useActivitiesQueries';
import type { SharedActivityMove } from '../model/activity-move-summary';
import { dayActivities } from '../model/day-activities';
import {
  formatActivityTimeRange,
  formatItineraryDayHeading,
  resolveConflictingTitles,
} from '../model/itinerary-formatters';

interface MoveActivitiesProps {
  tripId: string;
  day: ItineraryDayDto;
  days: ItineraryDayDto[];
  onMoved: (date: string, moves: SharedActivityMove[]) => void;
}

const checkboxClass =
  'size-4 shrink-0 accent-accent-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text';

export function MoveActivitiesDialog(props: MoveActivitiesProps) {
  const { t } = useTranslation('trips');
  const [open, setOpen] = useState(false);

  if (
    !open &&
    (props.days.length < 2 || (!props.day.timedItems.length && !props.day.untimedItems.length))
  ) {
    return null;
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <Button variant="secondary" size="sm">
          <ArrowRightLeft className="size-3.5" aria-hidden="true" />
          {t('move.title')}
        </Button>
      </Dialog.Trigger>
      {open ? (
        <MoveActivitiesContent
          {...props}
          onMoved={(date, moves) => {
            setOpen(false);
            props.onMoved(date, moves);
          }}
        />
      ) : null}
    </Dialog.Root>
  );
}

function MoveActivitiesContent({ tripId, day, days, onMoved }: MoveActivitiesProps) {
  const { t } = useTranslation('trips');
  const locale = useActiveLocale();
  const [destination, setDestination] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [acceptedToken, setAcceptedToken] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<'' | 'move.stale' | 'move.network' | 'move.error'>('');
  const movedSuccessfully = useRef(false);
  const queryClient = useQueryClient();
  const move = useMoveActivitiesMutation(tripId);
  const candidates = dayActivities(day, ['timed', 'untimed']);
  const destinationDate = days.some(({ date }) => date === destination && date !== day.date)
    ? destination
    : '';
  const activityIds = selected
    .filter((id) => candidates.some((activity) => activity.id === id))
    .sort();
  const selection = { sourceDate: day.date, destinationDate, activityIds };
  const preview = useActivityMovePreview(tripId, selection);
  const destinationDay = preview.data?.destinationDay;
  const selectedSchedule = destinationDay?.timedItems.filter(({ activity }) =>
    activityIds.includes(activity.id),
  );
  const hasOverlaps = selectedSchedule?.some((entry) => entry.hasTimeConflict) ?? false;
  const acceptOverlaps = acceptedToken !== null && acceptedToken === preview.data?.previewToken;
  const destinationItems = destinationDay
    ? dayActivities(destinationDay, ['banners', 'timed', 'untimed']).filter(
        ({ id }) => !activityIds.includes(id),
      )
    : [];

  function refreshItineraryAndPreview() {
    void queryClient.invalidateQueries({ queryKey: tripKeys.itinerary(tripId) });
    void queryClient.invalidateQueries({ queryKey: tripKeys.movePreviews(tripId) });
  }

  async function confirm() {
    if (
      !preview.data ||
      preview.isFetching ||
      preview.isError ||
      move.isPending ||
      (hasOverlaps && !acceptOverlaps)
    ) {
      return;
    }

    setSaveError('');
    try {
      const moved = await move.mutateAsync({
        ...selection,
        previewToken: preview.data.previewToken,
        acceptOverlaps,
      });
      movedSuccessfully.current = true;
      onMoved(
        destinationDate,
        moved.map(({ title, startDate, startTime, endTime }) => ({
          title,
          sourceDate: selection.sourceDate,
          destinationDate: startDate,
          startTime,
          endTime,
        })),
      );
    } catch (error) {
      const parsed = readApiError(error);
      const stale = parsed.kind === 'api' && parsed.code === 'ACTIVITY_MOVE_PREVIEW_STALE';
      if (stale || parsed.kind === 'network') {
        setAcceptedToken(null);
        setSaveError(stale ? 'move.stale' : 'move.network');
        refreshItineraryAndPreview();
        return;
      }
      setSaveError('move.error');
    }
  }

  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px]" />
      <Dialog.Content
        onCloseAutoFocus={(event) => {
          if (movedSuccessfully.current) event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          if (move.isPending) event.preventDefault();
        }}
        onPointerDownOutside={(event) => {
          if (move.isPending) event.preventDefault();
        }}
        className="fixed inset-x-0 bottom-0 z-30 max-h-[90dvh] overflow-y-auto rounded-t-2xl border border-border-strong bg-bg-surface p-4 shadow-2xl outline-none sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-3xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6"
      >
        <Dialog.Title className="font-display text-xl font-semibold">
          {t('move.title')}
        </Dialog.Title>
        <Dialog.Description className="mt-1 text-sm text-text-secondary">
          {t('move.scope')}
        </Dialog.Description>
        <form
          className="mt-4 space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void confirm();
          }}
        >
          <Field label={t('move.destinationDate')}>
            <Select
              value={destinationDate}
              disabled={move.isPending}
              onChange={(event) => {
                setDestination(event.target.value);
                setAcceptedToken(null);
                setSaveError('');
              }}
            >
              <option value="">{t('move.chooseDate')}</option>
              {days
                .filter(({ date }) => date !== day.date)
                .map(({ date, dayNumber }) => (
                  <option key={date} value={date}>
                    {t('itinerary.day', { day: dayNumber })} ·{' '}
                    {formatItineraryDayHeading(date, locale).fullLabel}
                  </option>
                ))}
            </Select>
          </Field>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <fieldset disabled={move.isPending} className="min-w-0">
              <legend className="mb-2 text-sm font-semibold">
                {t('move.originDay', {
                  day: day.dayNumber,
                  date: formatItineraryDayHeading(day.date, locale).shortLabel,
                })}
              </legend>
              {candidates.length ? (
                <ul className="space-y-2">
                  {candidates.map((activity) => {
                    const scheduled = selectedSchedule?.find(
                      (item) => item.activity.id === activity.id,
                    );
                    const current =
                      scheduled?.activity ??
                      destinationDay?.untimedItems.find((item) => item.id === activity.id) ??
                      activity;
                    const conflicts = resolveConflictingTitles(
                      scheduled?.conflictingActivityIds ?? [],
                      destinationDay?.timedItems ?? [],
                    );
                    return (
                      <li key={activity.id}>
                        <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border-subtle bg-bg-elevated px-3 py-2">
                          <input
                            type="checkbox"
                            className={checkboxClass}
                            checked={activityIds.includes(activity.id)}
                            onChange={(event) => {
                              setSelected(
                                event.target.checked
                                  ? [...activityIds, activity.id]
                                  : activityIds.filter((id) => id !== activity.id),
                              );
                              setAcceptedToken(null);
                              setSaveError('');
                            }}
                          />
                          <span className="min-w-0 space-y-0.5 text-sm wrap-anywhere">
                            <span className="block font-medium">{current.title}</span>
                            <span className="block text-xs text-text-secondary">
                              {formatActivityTimeRange(current.startTime, current.endTime, locale)}
                            </span>
                            {conflicts.length ? (
                              <span className="block text-xs text-warning">
                                {t('move.conflicts', { titles: conflicts.join(', ') })}
                              </span>
                            ) : null}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="text-sm text-text-secondary">{t('move.none')}</p>
              )}
            </fieldset>
            <section
              className="min-w-0"
              aria-label={t('move.destinationSchedule')}
              aria-busy={preview.isFetching}
            >
              <h3 className="mb-2 text-sm font-semibold">
                {destinationDay
                  ? t('move.namedDestination', {
                      day: destinationDay.dayNumber,
                      date: formatItineraryDayHeading(destinationDay.date, locale).shortLabel,
                    })
                  : t('move.destinationSchedule')}
              </h3>
              {preview.isFetching ? (
                <p role="status" className="text-sm text-text-secondary">
                  {t('move.previewLoading')}
                </p>
              ) : preview.isError ? (
                <>
                  <p role="alert" className="text-sm text-danger">
                    {t('move.previewError')}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-2"
                    onClick={refreshItineraryAndPreview}
                  >
                    {t('action.retry')}
                  </Button>
                </>
              ) : destinationItems.length ? (
                <ul className="space-y-2">
                  {destinationItems.map((activity) => (
                    <li
                      key={activity.id}
                      className="rounded-lg border border-border-subtle px-3 py-2 text-sm wrap-anywhere"
                    >
                      <span className="block font-medium">{activity.title}</span>
                      <span className="block text-xs text-text-secondary">
                        {formatActivityTimeRange(activity.startTime, activity.endTime, locale)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-text-secondary">
                  {destinationDay ? t('move.noScheduled') : t('move.previewHint')}
                </p>
              )}
            </section>
          </div>

          {hasOverlaps && preview.data ? (
            <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-warning/50 bg-warning-soft p-3 text-sm text-warning">
              <input
                type="checkbox"
                className={checkboxClass}
                checked={acceptOverlaps}
                disabled={move.isPending}
                onChange={(event) => {
                  setAcceptedToken(
                    event.target.checked ? (preview.data?.previewToken ?? null) : null,
                  );
                }}
              />
              {t('move.acceptOverlaps')}
            </label>
          ) : null}
          {saveError ? (
            <p role="alert" className="text-sm text-danger">
              {t(saveError)}
            </p>
          ) : null}
          <FormActions divided={false} className="gap-2">
            <Dialog.Close asChild>
              <Button variant="secondary" disabled={move.isPending}>
                {t('action.cancel')}
              </Button>
            </Dialog.Close>
            <Button
              type="submit"
              isLoading={move.isPending}
              disabled={
                !preview.data ||
                preview.isFetching ||
                preview.isError ||
                (hasOverlaps && !acceptOverlaps)
              }
            >
              {t('move.confirm')}
            </Button>
          </FormActions>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  );
}
