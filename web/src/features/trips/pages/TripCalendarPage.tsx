import { Trans, useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarPlus, Clock, Copy, ExternalLink, LocateFixed, Share2 } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { readApiError } from '@/shared/api/error-reader';
import { getRuntimeConfig } from '@/shared/environment/runtime-config';
import { useUnsavedChangesGuard } from '@/shared/hooks/useUnsavedChangesGuard';
import { useActiveLocale } from '@/shared/i18n';
import { countryDisplayName } from '../model/countries';
import { ROUTES } from '@/shared/routes/routes';
import {
  Button,
  Card,
  ConfirmDialog,
  Field,
  FormActions,
  Input,
  PageHeader,
  Skeleton,
  StateFeedback,
  UnsavedChangesDialog,
  buttonVariants,
} from '@/shared/ui';
import {
  configureTripCalendar,
  getTripCalendar,
  revokeTripCalendar,
  rotateTripCalendar,
  type TripCalendarStatus,
} from '../api/trip-calendar-api';
import type { TripDto } from '../api/trips-api';
import { useTripQuery } from '../hooks/useTripsQueries';
import {
  formatTimeZoneConversionExample,
  getCountryTimeZoneIds,
  getDeviceTimeZone,
  getTimeZoneOptions,
} from '../model/time-zones';
import { buildCalendarShareData, buildCalendarWebcalUrl } from '../model/trip-share-message';
import { TimeZoneCombobox } from '../ui/TimeZoneCombobox';

const googleCalendarUrl = 'https://calendar.google.com/calendar/r/settings/addbyurl';

type CalendarChange = { kind: 'configure'; timeZone: string } | { kind: 'rotate' | 'revoke' };

export function TripCalendarPage() {
  const { t } = useTranslation('trips');
  const { tripId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const queryKey = ['trip-calendar', tripId];
  const calendar = useQuery({
    queryKey,
    queryFn: ({ signal }) => getTripCalendar(tripId, signal),
    refetchOnWindowFocus: 'always',
  });
  const tripQuery = useTripQuery(tripId);

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6">
      <title>
        {tripQuery.data
          ? t('calendar.namedTitle', { name: tripQuery.data.name })
          : t('calendar.pageTitle')}
      </title>
      <PageHeader
        title={t('calendar.title')}
        description={t('calendar.intro')}
        back={{
          to: ROUTES.tripDetails(tripId, {
            view: searchParams.get('view') ?? undefined,
            day: searchParams.get('day') ?? undefined,
          }),
          label: t('action.backToItinerary'),
        }}
      />
      {calendar.isPending ? (
        <Skeleton className="h-48 w-full" />
      ) : calendar.isError ? (
        <StateFeedback
          variant="error"
          title={t('calendar.loadError')}
          onAction={() => void calendar.refetch()}
        />
      ) : (
        <CalendarSettings
          key={tripId}
          tripId={tripId}
          status={calendar.data}
          trip={tripQuery.data}
        />
      )}
    </section>
  );
}

function CalendarSettings({
  tripId,
  status,
  trip,
}: {
  tripId: string;
  status: TripCalendarStatus;
  trip?: TripDto;
}) {
  const { t } = useTranslation('trips');
  const queryClient = useQueryClient();
  const queryKey = ['trip-calendar', tripId];
  const [draftZone, setDraftZone] = useState<string | null>(null);
  const [zoneQuery, setZoneQuery] = useState<string | null>(null);
  const [confirmation, setConfirmation] = useState<'rotate' | 'revoke' | null>(null);
  const [feedback, setFeedback] = useState<
    | ''
    | 'calendar.revoked'
    | 'calendar.rotated'
    | 'calendar.zoneSaved'
    | 'calendar.linkCreated'
    | 'calendar.stale'
    | 'action.copiedLink'
    | 'calendar.linkSelected'
  >('');
  const [shareError, setShareError] = useState<'' | 'sharing.shareError'>('');
  const zoneField = useRef<HTMLInputElement>(null);
  const linkField = useRef<HTMLInputElement>(null);

  const locale = useActiveLocale();
  const countryName = trip ? countryDisplayName(trip.country, locale) : undefined;
  const options = useMemo(
    () => getTimeZoneOptions(trip?.startDate, locale),
    [trip?.startDate, locale],
  );
  const supportedIds = useMemo(() => new Set(options.map((option) => option.id)), [options]);
  const countryZoneIds = useMemo(
    () => getCountryTimeZoneIds(trip?.country.code, supportedIds),
    [trip?.country.code, supportedIds],
  );
  const deviceZone = useMemo(() => getDeviceTimeZone(supportedIds), [supportedIds]);

  const savedZone = status.active ? status.timeZone : '';
  const suggestedZone = !status.active && countryZoneIds.length === 1 ? countryZoneIds[0] : '';
  const timeZone = draftZone ?? (status.active ? savedZone : suggestedZone);
  const isUsingSuggestion = !status.active && draftZone === null && Boolean(suggestedZone);
  const hasUnsavedChanges = draftZone !== null && draftZone.trim() !== savedZone;
  const canSubmit = status.active
    ? Boolean(timeZone.trim()) && timeZone.trim() !== savedZone
    : Boolean(timeZone.trim());

  const guard = useUnsavedChangesGuard({ isDirty: hasUnsavedChanges });
  const feedUrl = status.active ? `${getRuntimeConfig().apiBaseUrl}${status.feedPath}` : '';
  const webcalUrl = status.active ? buildCalendarWebcalUrl(feedUrl) : null;
  const shareData = buildCalendarShareData(feedUrl, trip?.name, locale);
  const canNativeShare =
    status.active &&
    typeof navigator.share === 'function' &&
    (navigator.canShare?.(shareData) ?? true);

  const conversionExample = useMemo(
    () => formatTimeZoneConversionExample(timeZone, deviceZone, trip?.startDate, locale),
    [timeZone, deviceZone, trip?.startDate, locale],
  );

  const change = useMutation({
    mutationFn: async (action: CalendarChange): Promise<TripCalendarStatus> => {
      const generation = status.active ? status.generation : 'none';
      if (action.kind === 'configure')
        return configureTripCalendar(tripId, action.timeZone, generation);
      if (action.kind === 'rotate') return rotateTripCalendar(tripId, generation);
      await revokeTripCalendar(tripId, generation);
      return { active: false };
    },
    onMutate: async () => {
      setFeedback('');
      setShareError('');
      await queryClient.cancelQueries({ queryKey, exact: true });
    },
    onSuccess: async (nextStatus, action) => {
      await queryClient.cancelQueries({ queryKey, exact: true });
      queryClient.setQueryData(queryKey, nextStatus);
      setConfirmation(null);
      if (action.kind !== 'rotate') {
        setDraftZone(null);
        setZoneQuery(null);
      }
      if (action.kind === 'revoke') requestAnimationFrame(() => zoneField.current?.focus());
      setFeedback(
        action.kind === 'revoke'
          ? 'calendar.revoked'
          : action.kind === 'rotate'
            ? 'calendar.rotated'
            : status.active
              ? 'calendar.zoneSaved'
              : 'calendar.linkCreated',
      );
    },
    onError: async (error) => {
      const { code } = readApiError(error);
      if (code === 'INVALID_REQUEST') requestAnimationFrame(() => zoneField.current?.focus());
      if (code === 'CALENDAR_NOT_ACTIVE' || code === 'CALENDAR_CHANGED') {
        setConfirmation(null);
        await queryClient.invalidateQueries({ queryKey, exact: true });
        setFeedback('calendar.stale');
        requestAnimationFrame(() => zoneField.current?.focus());
      }
    },
  });

  const errorCode = readApiError(change.error).code;
  const zoneError =
    change.isError && change.variables?.kind === 'configure' && errorCode === 'INVALID_REQUEST'
      ? t('calendar.invalidZone')
      : undefined;
  const generalError =
    change.isError &&
    !zoneError &&
    errorCode !== 'CALENDAR_NOT_ACTIVE' &&
    errorCode !== 'CALENDAR_CHANGED';

  async function copyLink() {
    setShareError('');
    try {
      await navigator.clipboard.writeText(feedUrl);
      setFeedback('action.copiedLink');
    } catch {
      linkField.current?.focus();
      linkField.current?.select();
      setFeedback('calendar.linkSelected');
    }
  }

  async function shareFeedLink() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.share(shareData);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setShareError('sharing.shareError');
      }
    }
  }

  return (
    <>
      <Card className="space-y-4 p-5 sm:p-6">
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            change.mutate({ kind: 'configure', timeZone: timeZone.trim() });
          }}
        >
          <Field
            label={t('calendar.zone')}
            hint={t('calendar.zoneHint')}
            error={zoneError}
            required
          >
            <TimeZoneCombobox
              inputRef={zoneField}
              options={options}
              countryZoneIds={countryZoneIds}
              countryName={countryName}
              value={timeZone}
              query={zoneQuery}
              disabled={change.isPending}
              onQueryChange={(nextQuery) => {
                setZoneQuery(nextQuery);
                setDraftZone(nextQuery);
                if (change.isError) change.reset();
              }}
              onSelect={(zoneId) => {
                setDraftZone(zoneId);
                setZoneQuery(null);
                if (change.isError) change.reset();
              }}
            />
          </Field>

          {isUsingSuggestion && countryName ? (
            <p className="text-xs text-text-secondary">
              {t('calendar.suggestedFor', { country: countryName })}
            </p>
          ) : null}

          {deviceZone && deviceZone !== timeZone.trim() ? (
            <div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto min-h-11 px-2.5 text-xs text-accent-text"
                disabled={change.isPending}
                leftIcon={<LocateFixed className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                onClick={() => {
                  setDraftZone(deviceZone);
                  setZoneQuery(null);
                  if (change.isError) change.reset();
                }}
              >
                {t('calendar.useDeviceZone')}
              </Button>
            </div>
          ) : null}

          {conversionExample ? (
            <div className="flex items-start gap-2.5 rounded-lg border border-border-subtle bg-bg-elevated/60 px-3.5 py-2.5 text-xs leading-relaxed text-text-secondary">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-text-primary">{conversionExample}</p>
                <p>{t('calendar.mainZoneHint')}</p>
              </div>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-text-secondary">
              {t('calendar.mainZoneHint')}
            </p>
          )}

          <FormActions>
            <Button
              type="submit"
              disabled={!canSubmit || change.isPending}
              isLoading={change.isPending && change.variables.kind === 'configure'}
              leftIcon={<CalendarPlus size={17} aria-hidden="true" />}
            >
              {status.active ? t('calendar.saveZone') : t('calendar.createLink')}
            </Button>
          </FormActions>
        </form>
        {generalError && !confirmation && (
          <p role="alert" className="text-sm text-danger">
            {t('calendar.updateError')}
          </p>
        )}
      </Card>

      {status.active && (
        <Card className="min-w-0 space-y-4 p-5 sm:p-6">
          <h2 className="font-display text-lg font-semibold">{t('calendar.subscriptionLink')}</h2>
          <Field label={t('calendar.address')} hint={t('calendar.addressHint')}>
            <Input ref={linkField} value={feedUrl} readOnly />
          </Field>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {canNativeShare ? (
              <Button
                className="min-h-11"
                onClick={() => void shareFeedLink()}
                leftIcon={<Share2 size={17} aria-hidden="true" />}
              >
                {t('calendar.shareLink')}
              </Button>
            ) : null}
            <Button
              variant={canNativeShare ? 'secondary' : 'primary'}
              className="min-h-11"
              onClick={() => void copyLink()}
              leftIcon={<Copy size={17} aria-hidden="true" />}
            >
              {t('action.copyLink')}
            </Button>
            {webcalUrl ? (
              <a
                href={webcalUrl}
                className={buttonVariants({ variant: 'secondary', className: 'min-h-11' })}
              >
                <CalendarPlus size={17} aria-hidden="true" />
                {t('calendar.subscribe')}
              </a>
            ) : null}
            <a
              href={googleCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('calendar.openGoogleNewTab')}
              className={buttonVariants({ variant: 'ghost', className: 'min-h-11' })}
            >
              <ExternalLink size={17} aria-hidden="true" />
              {t('calendar.openGoogle')}
            </a>
          </div>
          <p className="text-sm leading-relaxed text-text-secondary">
            <Trans
              t={t}
              i18nKey="calendar.instructions"
              components={{ subscribe: <strong />, fromUrl: <strong /> }}
              values={{ subscribe: t('calendar.subscribe'), fromUrl: t('calendar.fromUrl') }}
            />
          </p>
          {shareError ? (
            <p role="alert" className="text-sm text-danger">
              {t(shareError)}
            </p>
          ) : null}
          <div className="flex flex-col flex-wrap gap-2 border-t border-border-subtle pt-3 sm:flex-row">
            {(['rotate', 'revoke'] as const).map((kind) => {
              const rotating = kind === 'rotate';
              const label = rotating ? t('calendar.rotate') : t('calendar.revoke');
              const description = rotating ? t('calendar.rotateHint') : t('calendar.revokeHint');
              return (
                <ConfirmDialog
                  key={kind}
                  open={confirmation === kind}
                  onOpenChange={(open) => {
                    change.reset();
                    setConfirmation(open ? kind : null);
                  }}
                  title={t(rotating ? 'calendar.confirmRotate' : 'calendar.confirmRevoke')}
                  description={description}
                  confirmLabel={label}
                  trigger={
                    <Button variant="ghost" className="min-h-11" disabled={change.isPending}>
                      {label}
                    </Button>
                  }
                  isConfirming={change.isPending && change.variables.kind === kind}
                  onConfirm={() => change.mutate({ kind })}
                >
                  {confirmation === kind && generalError && (
                    <p role="alert" className="mt-3 text-sm text-danger">
                      {t('calendar.linkUpdateError')}
                    </p>
                  )}
                </ConfirmDialog>
              );
            })}
          </div>
        </Card>
      )}
      <p role="status" className="min-h-5 text-sm text-text-secondary">
        {feedback ? t(feedback) : null}
      </p>
      <UnsavedChangesDialog guard={guard} />
    </>
  );
}
