import { useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { atlasKeys } from '../hooks/atlas-query-keys';
import type { AtlasConversation } from '../model/atlas-types';
import { AtlasChat } from '../ui/AtlasChat';

const STARTERS = [
  'Quero planejar uma viagem do zero',
  'Tenho as datas, me ajude a escolher o destino',
  'Um fim de semana perto de casa',
];

/** Trip-less planning from the Dashboard; a confirmed trip takes the conversation along. */
export function AtlasPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  function openCreatedTrip(tripId: string) {
    const conversation = queryClient.getQueryData<AtlasConversation | null>(atlasKeys.active(null));
    if (conversation) {
      // The API linked this conversation to the trip; the trip panel resumes it from cache.
      queryClient.setQueryData(atlasKeys.active(tripId), { ...conversation, tripId });
    }
    queryClient.removeQueries({ queryKey: atlasKeys.active(null) });
    navigate(ROUTES.tripDetails(tripId, { atlas: true }));
  }

  return (
    <section className="-mx-4 -my-6 flex h-[calc(100dvh-4rem-1px)] flex-col md:-mx-6 md:-my-8 lg:-mx-8">
      <title>Atlas · Poente</title>
      <AtlasChat
        tripId={null}
        title="Atlas"
        subtitle="Planeje uma nova viagem conversando"
        headerLeading={
          <Link
            to={ROUTES.home}
            aria-label="Voltar às minhas viagens"
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-text motion-reduce:transition-none"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="hidden sm:inline">Minhas viagens</span>
          </Link>
        }
        starters={STARTERS}
        onTripCreated={openCreatedTrip}
        layout="page"
        className="h-full"
      />
    </section>
  );
}
