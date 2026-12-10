import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { BackLink } from '@/shared/ui';
import { atlasKeys } from '../hooks/atlas-query-keys';
import type { AtlasConversation } from '../model/atlas-types';
import { AtlasChat } from '../ui/AtlasChat';

/** Trip-less planning from the Dashboard; a confirmed trip takes the conversation along. */
export function AtlasPage() {
  const { t } = useTranslation('assistant');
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
        subtitle={t('chat.globalSubtitle')}
        headerLeading={<BackLink to={ROUTES.home} label={t('chat.backToTrips')} />}
        starters={[
          t('chat.globalStarterPlan'),
          t('chat.globalStarterDates'),
          t('chat.globalStarterWeekend'),
        ]}
        onTripCreated={openCreatedTrip}
        layout="page"
        className="h-full"
      />
    </section>
  );
}
