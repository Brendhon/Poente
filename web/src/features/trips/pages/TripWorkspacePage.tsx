import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  Calendar,
  CalendarPlus,
  Ellipsis,
  MapPin,
  Plus,
  Settings,
  Share2,
  UsersRound,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router-dom';
import { ROUTES } from '@/shared/routes/routes';
import { localStorageKeys } from '@/shared/storage/keys';
import { appLocalStorage } from '@/shared/storage/storage';
import { BackLink, Badge, Button, buttonVariants, Skeleton, StateFeedback } from '@/shared/ui';
import type { ActivityDto } from '../api/activities-api';
import { useTripItineraryQuery } from '../hooks/useActivitiesQueries';
import { useTripQuery, useTripTravelersQuery } from '../hooks/useTripsQueries';
import type { SharedActivityMove } from '../model/activity-move-summary';
import { resolveConflictingTitles } from '../model/itinerary-formatters';
import {
  formatLocalIsoDate,
  formatTripDateRange,
  formatTripDuration,
  getTripDurationDays,
} from '../model/trip-dates';
import {
  getItineraryLoadErrorMessage,
  getTripsLoadErrorMessage,
  isTripMissingOrInvalidIdError,
} from '../model/trip-errors';
import { ActivityDetailSheet } from '../ui/ActivityDetailSheet';
import { ItineraryOverview } from '../ui/ItineraryOverview';
import { DayJumpNav } from '../ui/DayJumpNav';
import { ItineraryDaySection } from '../ui/ItineraryDaySection';
import { TripExpensesDialog } from '../ui/TripExpensesDialog';
import { TripStatusBadge } from '../ui/TripStatusBadge';

const tripMenuItemClass =
  'flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm text-text-primary outline-none data-highlighted:bg-bg-elevated data-highlighted:text-accent-text';

export function TripWorkspacePage() {
  const { tripId = '' } = useParams();
  const atlasButton = useOutletContext<ReactNode>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [lastMove, setLastMove] = useState<{
    tripId: string;
    date: string;
    activities: SharedActivityMove[];
  } | null>(null);
  const moveFeedback = lastMove?.tripId === tripId ? lastMove : null;
  const selectedActivityId = searchParams.get('activity');

  const tripQuery = useTripQuery(tripId);
  const itineraryQuery = useTripItineraryQuery(tripId, Boolean(tripQuery.data));

  const rosterQuery = useTripTravelersQuery(tripId, Boolean(tripQuery.data));
  const roster = rosterQuery.data;
  const travelerCount = roster ? roster.items.length + (roster.manualTravelerCount ?? 0) : 0;
  const travelerNames = roster?.items
    .slice(0, 3)
    .map((traveler) => traveler.name)
    .join(', ');

  const itinerary = itineraryQuery.data;
  const hasCosts = Boolean(
    itinerary?.expenses?.length ||
    itinerary?.days.some((entry) =>
      [
        ...entry.banners,
        ...entry.untimedItems,
        ...entry.timedItems.map(({ activity }) => activity),
      ].some((activity) => activity.costAmount != null),
    ),
  );

  const selectedContext = useMemo(() => {
    if (!selectedActivityId || !itinerary) {
      return { activity: undefined, conflictWarning: null as string | null };
    }

    let foundActivity: ActivityDto | undefined;
    const conflictMessages: string[] = [];

    for (const day of itinerary.days) {
      if (!foundActivity) {
        foundActivity =
          day.banners.find((item) => item.id === selectedActivityId) ??
          day.untimedItems.find((item) => item.id === selectedActivityId);
      }

      const scheduled = day.timedItems.find((item) => item.activity.id === selectedActivityId);
      if (scheduled) {
        foundActivity = scheduled.activity;
        if (scheduled.hasTimeConflict) {
          const conflictingTitles = resolveConflictingTitles(
            scheduled.conflictingActivityIds,
            day.timedItems,
          );
          if (conflictingTitles.length > 0) {
            conflictMessages.push(
              `Dia ${day.dayNumber}: conflito de horário com ${conflictingTitles.join(', ')}.`,
            );
          } else {
            conflictMessages.push(`Dia ${day.dayNumber}: conflito de horário detectado.`);
          }
        }
      }
    }

    return {
      activity: foundActivity,
      conflictWarning: conflictMessages.length > 0 ? conflictMessages.join(' ') : null,
    };
  }, [itinerary, selectedActivityId]);

  const [desktopQuery] = useState(() => window.matchMedia?.('(min-width: 1024px)'));
  const [isDesktop, setIsDesktop] = useState(desktopQuery?.matches ?? false);
  useEffect(() => {
    function resize(event: MediaQueryListEvent) {
      setIsDesktop(event.matches);
    }
    desktopQuery?.addEventListener('change', resize);
    return () => desktopQuery?.removeEventListener('change', resize);
  }, [desktopQuery]);
  const localDate = formatLocalIsoDate();
  const today = itinerary?.days.find((day) => day.date === localDate);
  const day =
    itinerary?.days.find((item) => item.date === searchParams.get('day')) ??
    today ??
    itinerary?.days[0];
  const requestedView = searchParams.get('view');
  const savedView = appLocalStorage.getItem(localStorageKeys.itineraryView);
  const preferredView = savedView === 'overview' || savedView === 'agenda' ? savedView : null;
  const view =
    requestedView === 'overview' || requestedView === 'agenda'
      ? requestedView
      : (preferredView ?? (today || !isDesktop ? 'agenda' : 'overview'));
  const dayNavigation = useRef<'focus' | 'scroll' | null>(null);
  useEffect(() => {
    if (dayNavigation.current && day) {
      const heading = document.getElementById(`day-heading-${day.date}`);
      if (dayNavigation.current === 'focus') heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'start' });
      dayNavigation.current = null;
    }
  }, [day, view]);

  useEffect(() => {
    if (!moveFeedback || day?.date !== moveFeedback.date) return;
    const frame = requestAnimationFrame(() => {
      const heading = document.getElementById(`day-heading-${moveFeedback.date}`);
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'nearest' });
    });
    return () => cancelAnimationFrame(frame);
  }, [day?.date, moveFeedback]);

  function showView(nextView: 'overview' | 'agenda', date = day?.date, persist = false) {
    if (persist) {
      appLocalStorage.setItem(localStorageKeys.itineraryView, nextView);
    }
    const next = new URLSearchParams(searchParams);
    dayNavigation.current =
      nextView !== 'agenda'
        ? null
        : view === 'overview'
          ? 'focus'
          : date !== day?.date
            ? 'scroll'
            : null;
    next.set('view', nextView);
    if (date) next.set('day', date);
    setSearchParams(next);
  }

  function handleSelectActivity(activityId: string) {
    const next = new URLSearchParams(searchParams);
    next.set('activity', activityId);
    next.set('view', view);
    if (day) next.set('day', day.date);
    setSearchParams(next, { replace: false });
  }

  function handleCloseActivity() {
    if (!searchParams.has('activity')) {
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.delete('activity');
    setSearchParams(next, { replace: true });
  }

  if (tripQuery.isLoading || (tripQuery.data && itineraryQuery.isLoading)) {
    return (
      <section
        role="status"
        aria-label="Carregando roteiro da viagem"
        className="flex flex-1 flex-col gap-6"
      >
        <title>{tripQuery.data ? `${tripQuery.data.name} · Poente` : 'Viagem · Poente'}</title>
        <Skeleton className="h-6 w-36" />
        <div className="space-y-2">
          <Skeleton className="h-9 w-72" />
          <Skeleton className="h-4 w-56" />
        </div>
        <div className="flex gap-2 overflow-hidden">
          <Skeleton className="h-11 w-28 rounded-full" />
          <Skeleton className="h-11 w-28 rounded-full" />
          <Skeleton className="h-11 w-28 rounded-full" />
        </div>
        <Skeleton className="h-56 w-full rounded-xl" />
        <Skeleton className="h-56 w-full rounded-xl" />
      </section>
    );
  }

  if (tripQuery.isError || !tripQuery.data) {
    const isNotFound = isTripMissingOrInvalidIdError(tripQuery.error);

    return (
      <section className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center">
        <title>Viagem · Poente</title>
        {isNotFound ? (
          <StateFeedback
            variant="empty"
            title="Viagem não encontrada"
            description="Esta viagem não existe, foi removida ou não pertence à sua conta."
            action={
              <Link to={ROUTES.home} className={buttonVariants({ variant: 'primary' })}>
                Voltar às viagens
              </Link>
            }
          />
        ) : (
          <StateFeedback
            variant="error"
            title="Não foi possível carregar a viagem"
            description={getTripsLoadErrorMessage(tripQuery.error)}
            actionLabel="Tentar novamente"
            onAction={() => {
              void tripQuery.refetch();
            }}
          />
        )}
      </section>
    );
  }

  const trip = tripQuery.data;
  const durationDays = getTripDurationDays(trip.startDate, trip.endDate);
  const itineraryContext = new URLSearchParams({ view });
  if (day) itineraryContext.set('day', day.date);
  const itinerarySearch = `?${itineraryContext}`;

  return (
    <section className="@container flex min-w-0 flex-1 flex-col gap-5 pb-20">
      <title>{`${trip.name} · Poente`}</title>
      <div className="sticky top-[var(--itinerary-sticky-top,calc(4rem+1px))] z-[5] flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border-subtle bg-bg-canvas py-1.5">
        <BackLink to={ROUTES.home} label="Voltar às minhas viagens" className="-ml-2" />
        <h1
          title={trip.name}
          className="line-clamp-2 min-w-0 flex-1 wrap-anywhere font-display text-lg leading-tight font-semibold sm:text-2xl"
        >
          {trip.name}
        </h1>
        {itinerary && (
          <div role="group" aria-label="Visualização do roteiro" className="flex shrink-0 gap-0.5">
            {(['overview', 'agenda'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={view === mode}
                onClick={() => showView(mode, day?.date, true)}
                className="min-h-11 rounded-lg px-2 text-sm font-medium text-text-secondary aria-pressed:bg-accent-soft aria-pressed:text-accent-text sm:px-3"
              >
                {mode === 'agenda' ? 'Agenda' : 'Visão geral'}
              </button>
            ))}
          </div>
        )}
        {view === 'agenda' && itinerary && day && (
          <DayJumpNav
            presentation="menu"
            days={itinerary.days}
            selected={day.date}
            onSelect={(date) => showView('agenda', date)}
          />
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-3 @5xl:flex-row @5xl:items-end @5xl:justify-between">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <TripStatusBadge status={trip.status} size="md" />
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
              <span>{trip.country.name}</span>
            </span>
            <span aria-hidden="true" className="text-text-secondary">
              ·
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-text-secondary">
              <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {formatTripDateRange(trip.startDate, trip.endDate)} (
                {formatTripDuration(durationDays)})
              </span>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-x-3">
            <Link
              to={{ pathname: ROUTES.tripTravelers(trip.id), search: itinerarySearch }}
              className="inline-flex min-h-11 max-w-full items-center gap-2 rounded-lg text-sm font-medium text-text-primary hover:text-accent-text"
            >
              <UsersRound className="size-4 shrink-0 text-accent-text" aria-hidden="true" />
              <span className="shrink-0">
                {travelerCount
                  ? `${travelerCount} ${travelerCount === 1 ? 'viajante' : 'viajantes'}`
                  : 'Viajantes'}
              </span>
              {travelerNames && (
                <span className="min-w-0 truncate font-normal text-text-secondary">
                  · {travelerNames}
                </span>
              )}
            </Link>

            {itinerary && (
              <TripExpensesDialog
                tripId={trip.id}
                currency={itinerary.budget.currency}
                total={hasCosts ? itinerary.budget.total : undefined}
                average={travelerCount > 0 ? itinerary.budget.averagePerTraveler : undefined}
                showTravelerLink={Boolean(roster) && travelerCount === 0}
                itinerarySearch={itinerarySearch}
                fractionDigits={trip.currencyFractionDigits ?? 2}
                expenses={itinerary.expenses ?? []}
              />
            )}
          </div>

          {(trip.description || trip.destinations.length > 0) && (
            <details className="min-w-0 max-w-full">
              <summary className="cursor-pointer text-sm text-text-secondary">
                Sobre a viagem
              </summary>
              {trip.description ? (
                <p className="mt-1.5 max-w-3xl whitespace-pre-line wrap-anywhere text-sm leading-relaxed text-text-secondary">
                  {trip.description}
                </p>
              ) : null}

              {trip.destinations.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 pt-1.5">
                  {trip.destinations.map((destination) => (
                    <Badge
                      key={destination}
                      variant="neutral"
                      size="sm"
                      className="min-w-0 max-w-full"
                    >
                      <span className="truncate leading-normal">{destination}</span>
                    </Badge>
                  ))}
                </div>
              ) : null}
            </details>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 @5xl:justify-end">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <Button
                variant="secondary"
                className="px-3"
                aria-label="Mais ações da viagem"
                leftIcon={<Ellipsis className="h-4 w-4 shrink-0" aria-hidden="true" />}
              >
                Mais
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={8}
                collisionPadding={12}
                className="z-20 min-w-44 rounded-xl border border-border-strong bg-bg-surface p-1 shadow-xl"
              >
                <DropdownMenu.Item asChild className={tripMenuItemClass}>
                  <Link to={{ pathname: ROUTES.tripCalendar(trip.id), search: itinerarySearch }}>
                    <CalendarPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Adicionar à agenda
                  </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild className={tripMenuItemClass}>
                  <Link to={{ pathname: ROUTES.tripEdit(trip.id), search: itinerarySearch }}>
                    <Settings className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Configurações
                  </Link>
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
          <Link
            to={{ pathname: ROUTES.tripSharing(trip.id), search: itinerarySearch }}
            className={buttonVariants({
              variant: 'secondary',
              className: 'min-h-11 px-3',
            })}
          >
            <Share2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            Compartilhar
          </Link>
          <Link
            to={ROUTES.activityNew(trip.id, { date: view === 'agenda' ? day?.date : undefined })}
            state={{ view, day: day?.date }}
            className={buttonVariants({
              variant: 'primary',
              className: 'w-full px-3 sm:w-auto',
            })}
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Nova atividade</span>
          </Link>
        </div>
      </div>

      {!itinerary ? (
        <StateFeedback
          variant="error"
          title="Não foi possível carregar o roteiro"
          description={getItineraryLoadErrorMessage(itineraryQuery.error)}
          actionLabel="Tentar novamente"
          onAction={() => {
            void itineraryQuery.refetch();
          }}
        />
      ) : view === 'overview' ? (
        <ItineraryOverview
          tripId={trip.id}
          days={itinerary.days}
          currency={itinerary.budget.currency}
          openDay={(date) => showView('agenda', date)}
        />
      ) : (
        day && (
          <div className="grid min-w-0 items-start gap-4 @3xl:grid-cols-[12rem_minmax(0,1fr)] @3xl:[--itinerary-day-offset:4rem]">
            <DayJumpNav
              presentation="sidebar"
              days={itinerary.days}
              selected={day.date}
              onSelect={(date) => showView('agenda', date)}
            />
            <ItineraryDaySection
              tripId={trip.id}
              day={day}
              days={itinerary.days}
              currency={itinerary.budget.currency}
              movedActivities={
                moveFeedback?.date === day.date ? moveFeedback.activities : undefined
              }
              onMoved={(date, activities) => {
                setLastMove({ tripId: trip.id, date, activities });
                showView('agenda', date);
              }}
              onSelectActivity={handleSelectActivity}
            />
          </div>
        )
      )}

      {atlasButton}
      <ActivityDetailSheet
        key={selectedActivityId ?? 'closed'}
        tripId={trip.id}
        activityId={selectedActivityId}
        initialActivity={selectedContext.activity}
        currency={itinerary?.budget.currency}
        conflictWarning={selectedContext.conflictWarning}
        onClose={handleCloseActivity}
      />
    </section>
  );
}
