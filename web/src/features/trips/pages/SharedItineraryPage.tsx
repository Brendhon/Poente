import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { readApiError } from '@/shared/api/error-reader';
import { StateFeedback } from '@/shared/ui';
import { getSharedItinerary } from '../api/trip-sharing-api';
import { SharedItineraryDocument, SharedItineraryLoading } from '../ui/SharedItineraryDocument';

export function SharedItineraryPage() {
  const { hash } = useLocation();
  const token = hash.slice(1);
  const validToken = /^[A-Za-z0-9_-]{43}$/.test(token);
  const query = useQuery({
    queryKey: ['shared-itinerary', token],
    queryFn: ({ signal }) => getSharedItinerary(token, signal),
    enabled: validToken,
    gcTime: 0,
    retry: false,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
  });
  const { refetch } = query;
  useEffect(() => {
    if (!validToken) return;
    function revalidate(event: PageTransitionEvent) {
      if (event.persisted) void refetch();
    }
    window.addEventListener('pageshow', revalidate);
    return () => window.removeEventListener('pageshow', revalidate);
  }, [refetch, validToken]);

  const unavailable =
    !validToken || readApiError(query.error).code === 'SHARED_ITINERARY_NOT_FOUND';

  return (
    <div className="min-h-dvh bg-bg-canvas text-text-primary">
      <title>Roteiro compartilhado · Poente</title>
      <meta name="robots" content="noindex, nofollow" />
      <header className="border-b border-border-subtle">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-4 py-4 sm:px-6">
          <img src="/logo.svg" alt="" width="32" height="32" />
          <span className="font-display text-xl font-semibold">Poente</span>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
        {unavailable ? (
          <StateFeedback
            variant="error"
            title="Link indisponível"
            description="Confira o endereço ou peça um novo link a quem compartilhou o roteiro."
          />
        ) : query.isPending ? (
          <SharedItineraryLoading />
        ) : query.isError ? (
          <StateFeedback
            variant="error"
            title="Não foi possível carregar o roteiro"
            onAction={() => void refetch()}
          />
        ) : (
          <SharedItineraryDocument itinerary={query.data} />
        )}
      </main>
    </div>
  );
}
