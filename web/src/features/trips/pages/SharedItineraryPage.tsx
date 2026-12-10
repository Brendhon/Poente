import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { Copy, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { readApiError } from '@/shared/api/error-reader';
import { useApiReadiness } from '@/shared/providers';
import { ROUTES } from '@/shared/routes/routes';
import { Button, StateFeedback } from '@/shared/ui';
import { getSharedItinerary, type SharedItinerary } from '../api/trip-sharing-api';
import { buildItineraryShareData } from '../model/trip-share-message';
import { SharedItineraryDocument, SharedItineraryLoading } from '../ui/SharedItineraryDocument';

export function SharedItineraryPage() {
  const { t } = useTranslation('trips');
  const { hash } = useLocation();
  const { status: apiStatus, retry: retryApi } = useApiReadiness();
  const token = hash.slice(1);
  const validToken = /^[A-Za-z0-9_-]{43}$/.test(token);
  const query = useQuery({
    queryKey: ['shared-itinerary', token],
    queryFn: ({ signal }) => getSharedItinerary(token, signal),
    enabled: validToken && apiStatus === 'ready',
    gcTime: 0,
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  const { refetch } = query;
  useEffect(() => {
    if (!validToken || apiStatus !== 'ready') return;
    function revalidate(event: PageTransitionEvent) {
      if (event.persisted) void refetch();
    }
    window.addEventListener('pageshow', revalidate);
    return () => window.removeEventListener('pageshow', revalidate);
  }, [apiStatus, refetch, validToken]);

  const unavailable =
    !validToken || readApiError(query.error).code === 'SHARED_ITINERARY_NOT_FOUND';
  const waitingForApi =
    validToken && !query.data && (apiStatus === 'checking' || apiStatus === 'waking');
  const apiUnavailable = validToken && !query.data && apiStatus === 'unavailable';

  return (
    <div className="min-h-dvh bg-bg-canvas text-text-primary">
      <title>{query.data ? `${query.data.title} · Poente` : t('sharing.guestTitle')}</title>
      <meta name="robots" content="noindex, nofollow" />
      <GuestHeader itinerary={query.data} hash={hash} />
      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        {unavailable ? (
          <StateFeedback
            variant="error"
            title={t('sharing.unavailable')}
            description={t('sharing.unavailableHint')}
          />
        ) : waitingForApi ? (
          <SharedItineraryLoading />
        ) : apiUnavailable ? (
          <StateFeedback variant="error" title={t('itinerary.loadError')} onAction={retryApi} />
        ) : query.isPending ? (
          <SharedItineraryLoading />
        ) : query.isError ? (
          <StateFeedback
            variant="error"
            title={t('itinerary.loadError')}
            onAction={() => void refetch()}
          />
        ) : (
          <SharedItineraryDocument itinerary={query.data} />
        )}
      </main>
    </div>
  );
}

function GuestHeader({ itinerary, hash }: { itinerary?: SharedItinerary; hash: string }) {
  const { t } = useTranslation('trips');
  const [feedback, setFeedback] = useState<'' | 'action.copiedLink' | 'sharing.guestCopyError'>('');
  const shareUrl = new URL(`${ROUTES.sharedItinerary}${hash}`, window.location.origin).href;
  const shareData = buildItineraryShareData(shareUrl, itinerary);
  const nativeShare =
    Boolean(itinerary) &&
    typeof navigator.share === 'function' &&
    (navigator.canShare?.(shareData) ?? true);

  async function copyLink() {
    setFeedback('');
    try {
      await navigator.clipboard.writeText(shareUrl);
      setFeedback('action.copiedLink');
    } catch {
      setFeedback('sharing.guestCopyError');
    }
  }

  async function shareLink() {
    setFeedback('');
    try {
      await navigator.share(shareData);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        await copyLink();
      }
    }
  }

  return (
    <header className="border-b border-border-subtle">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          to={ROUTES.home}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg pr-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text focus-visible:ring-offset-2 focus-visible:ring-offset-bg-canvas"
        >
          <img src="/logo.svg" alt="" width="32" height="32" />
          <span className="font-display text-xl font-semibold">Poente</span>
        </Link>
        {itinerary ? (
          nativeShare ? (
            <Button
              variant="secondary"
              size="sm"
              className="min-h-11"
              leftIcon={<Share2 size={16} aria-hidden="true" />}
              onClick={() => void shareLink()}
            >
              {t('action.share')}
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              className="min-h-11"
              leftIcon={<Copy size={16} aria-hidden="true" />}
              onClick={() => void copyLink()}
            >
              {t('action.copyLink')}
            </Button>
          )
        ) : null}
      </div>
      <p
        role="status"
        className="mx-auto max-w-3xl px-4 pb-2 text-right text-xs text-text-secondary empty:hidden sm:px-6"
      >
        {feedback ? t(feedback) : null}
      </p>
    </header>
  );
}
