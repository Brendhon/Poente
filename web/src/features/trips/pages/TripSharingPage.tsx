import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Share2 } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { readApiError } from '@/shared/api/error-reader';
import { ROUTES } from '@/shared/routes/routes';
import {
  Badge,
  Button,
  ChoiceMenu,
  ConfirmDialog,
  PageHeader,
  StateFeedback,
  buttonVariants,
} from '@/shared/ui';
import {
  enableTripSharing,
  getTripSharing,
  getTripSharingPreview,
  revokeTripSharing,
  type TravelerVisibility,
  type TripSharingSettings,
  type TripSharingStatus,
} from '../api/trip-sharing-api';
import { buildItineraryShareData, formatItineraryShareMessage } from '../model/trip-share-message';
import { SharedItineraryDocument, SharedItineraryLoading } from '../ui/SharedItineraryDocument';

export function TripSharingPage() {
  const { t } = useTranslation('trips');
  const { tripId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const statusQuery = useQuery({
    queryKey: ['trip-sharing', tripId],
    queryFn: ({ signal }) => getTripSharing(tripId, signal),
    refetchOnWindowFocus: 'always',
  });

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6">
      {!statusQuery.isSuccess ? <title>{t('sharing.pageTitle')}</title> : null}
      <PageHeader
        title={t('sharing.title')}
        back={{
          to: ROUTES.tripDetails(tripId, {
            view: searchParams.get('view') ?? undefined,
            day: searchParams.get('day') ?? undefined,
          }),
          label: t('action.backToItinerary'),
        }}
      />
      {statusQuery.isPending ? (
        <SharedItineraryLoading />
      ) : statusQuery.isError ? (
        <StateFeedback
          variant="error"
          title={t('sharing.loadError')}
          onAction={() => void statusQuery.refetch()}
        />
      ) : (
        <SharingSettings key={tripId} tripId={tripId} status={statusQuery.data} />
      )}
    </section>
  );
}

function SharingSettings({ tripId, status }: { tripId: string; status: TripSharingStatus }) {
  const { t } = useTranslation('trips');
  const [draftCosts, setDraftCosts] = useState<boolean | null>(null);
  const [draftTravelers, setDraftTravelers] = useState<TravelerVisibility | null>(null);
  const travelerVisibilityHint = useId();
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [wasRevoked, setWasRevoked] = useState(false);
  const [feedback, setFeedback] = useState<
    | ''
    | 'sharing.deactivated'
    | 'sharing.updated'
    | 'sharing.activated'
    | 'action.copiedLink'
    | 'sharing.selectLink'
    | 'sharing.copiedMessage'
    | 'sharing.selectMessage'
  >('');
  const [shareError, setShareError] = useState<'' | 'sharing.stale' | 'sharing.shareError'>('');
  const [copyFallback, setCopyFallback] = useState<'link' | 'message' | null>(null);
  const costsCheckbox = useRef<HTMLInputElement>(null);
  const sharingHeading = useRef<HTMLHeadingElement>(null);
  const copyField = useRef<HTMLInputElement>(null);
  const copyMessageField = useRef<HTMLTextAreaElement>(null);
  const includeCosts = draftCosts ?? status.includeCosts;
  const travelerVisibility = draftTravelers ?? status.travelerVisibility ?? 'none';
  const settings = { includeCosts, travelerVisibility };
  const hasUnsavedSettings =
    status.active &&
    (includeCosts !== status.includeCosts ||
      travelerVisibility !== (status.travelerVisibility ?? 'none'));
  const queryClient = useQueryClient();
  const preview = useQuery({
    queryKey: ['trip-sharing', tripId, 'preview', includeCosts, travelerVisibility],
    queryFn: ({ signal }) => getTripSharingPreview(tripId, settings, signal),
  });

  const changeSharing = useMutation({
    mutationFn: async (nextSettings: TripSharingSettings | null): Promise<TripSharingStatus> => {
      if (nextSettings !== null)
        return enableTripSharing(tripId, nextSettings, status.active ? status : undefined);
      if (status.active) await revokeTripSharing(tripId, status.token);
      return { active: false, includeCosts: false, travelerVisibility: 'none' };
    },
    onSuccess: (updated, nextSettings) => {
      queryClient.setQueryData(['trip-sharing', tripId], updated);
      setDraftCosts(null);
      setDraftTravelers(null);
      setRevokeOpen(false);
      setCopyFallback(null);
      setWasRevoked(nextSettings === null);
      requestAnimationFrame(() => {
        if (nextSettings === null || !status.active) sharingHeading.current?.focus();
        else costsCheckbox.current?.focus();
      });
      setFeedback(
        nextSettings === null
          ? 'sharing.deactivated'
          : status.active
            ? 'sharing.updated'
            : 'sharing.activated',
      );
    },
    onError: async (error) => {
      if (readApiError(error).code !== 'TRIP_SHARING_CHANGED') return;
      setDraftCosts(null);
      setDraftTravelers(null);
      setRevokeOpen(false);
      setCopyFallback(null);
      setShareError('sharing.stale');
      await queryClient.invalidateQueries({ queryKey: ['trip-sharing', tripId], exact: true });
      requestAnimationFrame(() => costsCheckbox.current?.focus());
    },
  });
  const sharingFailed =
    changeSharing.isError && readApiError(changeSharing.error).code !== 'TRIP_SHARING_CHANGED';

  const url = status.active
    ? new URL(`${ROUTES.sharedItinerary}#${status.token}`, window.location.origin).href
    : '';
  const shareData = buildItineraryShareData(url, preview.data);
  const shareMessage = formatItineraryShareMessage(url, preview.data);
  const nativeShare =
    status.active &&
    typeof navigator.share === 'function' &&
    (navigator.canShare?.(shareData) ?? true);

  async function copyLink() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.clipboard.writeText(url);
      setCopyFallback(null);
      setFeedback('action.copiedLink');
    } catch {
      setCopyFallback('link');
      setFeedback('sharing.selectLink');
      requestAnimationFrame(() => copyField.current?.focus());
    }
  }

  async function copyMessage() {
    setShareError('');
    setFeedback('');
    try {
      await navigator.clipboard.writeText(shareMessage);
      setCopyFallback(null);
      setFeedback('sharing.copiedMessage');
    } catch {
      setCopyFallback('message');
      setFeedback('sharing.selectMessage');
      requestAnimationFrame(() => copyMessageField.current?.focus());
    }
  }

  async function shareLink() {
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

  function save(nextSettings: TripSharingSettings | null) {
    setFeedback('');
    setShareError('');
    changeSharing.mutate(nextSettings);
  }

  return (
    <>
      <title>
        {preview.data
          ? t('sharing.namedTitle', { title: preview.data.title })
          : t('sharing.pageTitle')}
      </title>
      <section
        aria-labelledby="sharing-heading"
        className="space-y-4 rounded-xl border border-border-subtle bg-bg-surface p-4 sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="sharing-heading"
            ref={sharingHeading}
            tabIndex={-1}
            className="font-display text-lg font-semibold"
          >
            {t('sharing.link')}
          </h2>
          <Badge variant={status.active ? 'success' : 'neutral'}>
            {status.active
              ? t('sharing.active')
              : wasRevoked
                ? t('sharing.inactive')
                : t('sharing.private')}
          </Badge>
        </div>
        {status.active ? (
          <p className="text-sm text-text-secondary">{t('sharing.publicHint')}</p>
        ) : (
          <p className="text-sm text-text-secondary">{t('sharing.enableHint')}</p>
        )}
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-sm font-medium">
          <input
            type="checkbox"
            ref={costsCheckbox}
            checked={includeCosts}
            disabled={changeSharing.isPending}
            onChange={(event) => {
              setDraftCosts(event.target.checked);
              setFeedback('');
              setCopyFallback(null);
              setShareError('');
              changeSharing.reset();
            }}
            className="size-5 shrink-0 accent-accent-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-text"
          />
          {t('sharing.includeCosts')}
        </label>
        <div className="max-w-sm space-y-1">
          <p className="text-sm font-medium">{t('sharing.travelersVisibility')}</p>
          <ChoiceMenu
            label={t('sharing.travelersVisibility')}
            value={travelerVisibility}
            descriptionId={travelerVisibilityHint}
            disabled={changeSharing.isPending}
            options={[
              { value: 'none', label: t('sharing.hide') },
              { value: 'count', label: t('sharing.showCount') },
              { value: 'names', label: t('sharing.showNames') },
            ]}
            onChange={(value) => {
              setDraftTravelers(value as TravelerVisibility);
              setFeedback('');
              setCopyFallback(null);
              setShareError('');
              changeSharing.reset();
            }}
          />
        </div>
        <p id={travelerVisibilityHint} className="text-sm text-text-secondary">
          {t('sharing.namesHint')}
        </p>
        {hasUnsavedSettings ? (
          <p className="text-sm text-text-secondary">{t('sharing.saveBeforeSharing')}</p>
        ) : null}
        {!status.active || hasUnsavedSettings ? (
          <div className="space-y-2">
            <Button
              isLoading={changeSharing.isPending && !revokeOpen}
              disabled={!preview.isSuccess}
              onClick={() => save(settings)}
            >
              {status.active
                ? t('sharing.saveVisibility')
                : wasRevoked
                  ? t('sharing.enableNewLink')
                  : t('sharing.enableLink')}
            </Button>
            {sharingFailed && !revokeOpen ? (
              <p role="alert" className="text-sm text-danger">
                {t('sharing.saveError')}
              </p>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col flex-wrap gap-2 sm:flex-row">
            {nativeShare ? (
              <Button
                disabled={changeSharing.isPending}
                leftIcon={<Share2 size={17} aria-hidden="true" />}
                onClick={() => void shareLink()}
              >
                {t('action.share')}
              </Button>
            ) : null}
            <Button
              variant={nativeShare ? 'secondary' : 'primary'}
              disabled={changeSharing.isPending}
              leftIcon={<Copy size={17} aria-hidden="true" />}
              onClick={() => void copyLink()}
            >
              {t('action.copyLink')}
            </Button>
            <Button
              variant="secondary"
              disabled={changeSharing.isPending}
              leftIcon={<Copy size={17} aria-hidden="true" />}
              onClick={() => void copyMessage()}
            >
              {t('sharing.copyMessage')}
            </Button>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonVariants({ variant: 'ghost' })}
            >
              {t('sharing.openPublic')}
              <span className="sr-only">{t('action.newTab')}</span>
            </a>
          </div>
        )}
        {copyFallback === 'link' && status.active && !hasUnsavedSettings ? (
          <label className="block space-y-1 text-sm">
            <span>{t('sharing.address')}</span>
            <input
              ref={copyField}
              value={url}
              readOnly
              onFocus={(event) => event.currentTarget.select()}
              className="min-h-11 w-full rounded-lg border border-border-strong bg-bg-elevated px-3"
            />
          </label>
        ) : null}
        {copyFallback === 'message' && status.active && !hasUnsavedSettings ? (
          <label className="block space-y-1 text-sm">
            <span>{t('sharing.readyMessage')}</span>
            <textarea
              ref={copyMessageField}
              value={shareMessage}
              readOnly
              rows={3}
              onFocus={(event) => event.currentTarget.select()}
              className="w-full rounded-lg border border-border-strong bg-bg-elevated p-3 text-sm"
            />
          </label>
        ) : null}
        <p role="status" className="text-sm text-text-secondary empty:sr-only">
          {feedback ? t(feedback) : null}
        </p>
        {shareError ? (
          <p role="alert" className="text-sm text-danger">
            {t(shareError)}
          </p>
        ) : null}
        {status.active ? (
          <ConfirmDialog
            trigger={
              <Button
                variant="ghost"
                disabled={changeSharing.isPending}
                className="px-0 text-danger hover:bg-transparent hover:underline"
              >
                {t('sharing.disableLink')}
              </Button>
            }
            open={revokeOpen}
            onOpenChange={(open) => {
              setRevokeOpen(open);
              changeSharing.reset();
            }}
            title={t('sharing.confirmDisable')}
            description={t('sharing.disableHint')}
            confirmLabel={t('sharing.disableLink')}
            isConfirming={changeSharing.isPending}
            onConfirm={() => save(null)}
          >
            {sharingFailed ? (
              <p role="alert" className="mt-3 text-sm text-danger">
                {t('sharing.disableError')}
              </p>
            ) : null}
          </ConfirmDialog>
        ) : null}
      </section>
      <section aria-labelledby="sharing-preview-heading" className="space-y-4">
        <h2 id="sharing-preview-heading" className="font-display text-lg font-semibold">
          {t('sharing.preview')}
        </h2>
        {preview.isPending ? (
          <SharedItineraryLoading />
        ) : preview.isError ? (
          <StateFeedback
            variant="error"
            title={t('sharing.previewError')}
            onAction={() => void preview.refetch()}
          />
        ) : (
          <SharedItineraryDocument itinerary={preview.data} embedded compact />
        )}
      </section>
    </>
  );
}
