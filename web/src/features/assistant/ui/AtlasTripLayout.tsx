import { useTranslation } from 'react-i18next';
import * as Dialog from '@radix-ui/react-dialog';
import { useQueryClient } from '@tanstack/react-query';
import { useLayoutEffect, useRef } from 'react';
import { Sparkles, X } from 'lucide-react';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import { dayActivities, useTripItineraryQuery, useTripQuery } from '@/features/trips';
import { useActiveLocale } from '@/shared/i18n';
import { ROUTES } from '@/shared/routes/routes';
import { Button, cn, Skeleton } from '@/shared/ui';
import { atlasKeys } from '../hooks/atlas-query-keys';
import { useAtlasPanel } from '../hooks/useAtlasPanel';
import type { AtlasFocus } from '../model/atlas-types';
import { formatDay } from '../model/proposal-view';
import { AtlasChat } from './AtlasChat';

/**
 * Keeps only a focus that still exists in the itinerary, so a stale or hand-edited link (deleted
 * activity, day outside the trip, invalid date) never blocks sending or breaks the page.
 */
function useResolvedFocus(
  tripId: string,
  focus: AtlasFocus | undefined,
): { focus: AtlasFocus; label: string } | undefined {
  const { t } = useTranslation('assistant');
  const locale = useActiveLocale();
  const itinerary = useTripItineraryQuery(tripId, Boolean(focus)).data;
  if (!focus || !itinerary) return undefined;
  for (const day of itinerary.days) {
    if (focus.activityId) {
      const activity = dayActivities(day, ['banners', 'untimed', 'timed']).find(
        (item) => item.id === focus.activityId,
      );
      if (activity) {
        return {
          focus: { activityId: activity.id },
          label: t('chat.activityFocus', { title: activity.title }),
        };
      }
    } else if (day.date === focus.date) {
      return {
        focus: { date: day.date },
        label: t('chat.dayFocus', { day: day.dayNumber, date: formatDay(day.date, locale) }),
      };
    }
  }
  return undefined;
}

/** Layout route: the trip workspace with Atlas beside it: docked on wide screens, an overlay below that. */
export function AtlasTripLayout() {
  const { t } = useTranslation('assistant');
  const { tripId = '' } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const panel = useAtlasPanel();
  const atlasButton = useRef<HTMLButtonElement>(null);
  const overlayOpener = useRef<HTMLElement | null>(null);
  const tripQuery = useTripQuery(tripId);
  const trip = tripQuery.data;
  const docked = !tripQuery.isError && panel.docked && panel.isOpen;
  const atlasAside = useRef<HTMLElement>(null);
  const itineraryPane = useRef<HTMLDivElement>(null);
  const scrollPosition = useRef(0);

  useLayoutEffect(() => {
    const pane = itineraryPane.current;
    if (docked && pane) {
      pane.scrollTop = scrollPosition.current;
      if (document.activeElement === document.body)
        atlasAside.current?.focus({ preventScroll: true });
    }
    if (!docked && scrollPosition.current) window.scrollTo(0, scrollPosition.current);
  }, [docked]);

  const resolved = useResolvedFocus(tripId, panel.focus);

  // Same tree before and after the trip loads, so the workspace below never remounts.
  const chat = trip ? (
    <AtlasChat
      key={trip.id}
      tripId={trip.id}
      title="Atlas"
      subtitle={trip.name}
      starters={[t('chat.tripStarterDay'), t('chat.tripStarterFood'), t('chat.tripStarterAdvice')]}
      focus={resolved?.focus}
      focusLabel={resolved?.label}
      onClearFocus={panel.clearFocus}
      onTripDeleted={() => {
        queryClient.removeQueries({ queryKey: atlasKeys.active(trip.id) });
        navigate(ROUTES.home, { replace: true });
      }}
      layout="panel"
      className="h-full"
      headerActions={
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('chat.closeAtlas')}
          onClick={() => {
            if (docked) scrollPosition.current = itineraryPane.current?.scrollTop ?? 0;
            panel.close();
            if (docked)
              requestAnimationFrame(() => atlasButton.current?.focus({ preventScroll: true }));
          }}
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </Button>
      }
    />
  ) : null;

  // Docked, the workspace fills the viewport below the app header so the page never scrolls:
  // the itinerary and Atlas each scroll in their own pane, side by side with a gutter. The
  // wrappers stay the same elements either way, so the workspace never remounts on toggle.
  return (
    <div
      className={cn(
        docked ? 'fixed inset-x-0 bottom-0 top-[calc(4rem+1px)]' : 'flex flex-1 flex-col',
      )}
    >
      <div
        className={cn(
          'flex flex-1 flex-col',
          docked && 'mx-auto h-full w-full max-w-[100rem] flex-row gap-6 px-6 py-6 lg:px-8',
        )}
      >
        <div
          ref={itineraryPane}
          className={cn(
            'flex min-w-0 flex-1 flex-col',
            docked &&
              'relative overflow-y-auto overscroll-contain pr-2 [--itinerary-sticky-top:0px]',
          )}
        >
          <Outlet
            context={
              chat && !panel.isOpen ? (
                <Button
                  ref={atlasButton}
                  variant="primary"
                  aria-haspopup={panel.docked ? undefined : 'dialog'}
                  leftIcon={<Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 rounded-full shadow-lg sm:right-6"
                  onClick={() => {
                    scrollPosition.current = window.scrollY;
                    overlayOpener.current = document.activeElement as HTMLElement | null;
                    panel.open();
                  }}
                >
                  Atlas
                </Button>
              ) : null
            }
          />
        </div>

        {docked ? (
          <aside
            ref={atlasAside}
            tabIndex={-1}
            aria-label="Atlas"
            className="flex w-[26rem] shrink-0 flex-col overflow-hidden rounded-2xl border border-border-subtle bg-bg-surface 2xl:w-[30rem]"
          >
            {chat ?? <Skeleton className="m-4 h-24 rounded-xl" />}
          </aside>
        ) : null}
      </div>

      {chat && !panel.docked ? (
        <Dialog.Root open={panel.isOpen} onOpenChange={(open) => !open && panel.close()}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-30 bg-black/60 backdrop-blur-[2px] max-md:hidden" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-0 z-30 flex flex-col bg-bg-surface focus:outline-none md:left-auto md:w-[28rem] md:border-l md:border-border-subtle md:shadow-2xl"
              onOpenAutoFocus={() => {
                if (
                  document.activeElement instanceof HTMLElement &&
                  document.activeElement !== document.body
                ) {
                  overlayOpener.current = document.activeElement;
                }
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                const opener = overlayOpener.current;
                overlayOpener.current = null;
                if (opener?.isConnected && opener !== document.body)
                  opener.focus({ preventScroll: true });
                else atlasButton.current?.focus({ preventScroll: true });
              }}
            >
              <Dialog.Title className="sr-only">Atlas</Dialog.Title>
              {chat}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      ) : null}
    </div>
  );
}
